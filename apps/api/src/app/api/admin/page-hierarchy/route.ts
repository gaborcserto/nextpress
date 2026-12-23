import { prisma } from "@nextpress/db";
import { PageHierarchyMutationSchema } from "@nextpress/shared/api-contracts";
import { isPagePath, maxPageDepth } from "@nextpress/shared/content";
import { writeServerLog } from "@nextpress/shared/server-logging";

import { bad, conflict, notfound, ok, oops } from "@/lib/api/http";
import { apiLogContext } from "@/lib/api/request-log-context.server";
import { withAuth } from "@/lib/auth/auth-server";

import type { Prisma } from "@nextpress/db";
import type { z } from "zod";

export const GET = withAuth(["ADMIN", "EDITOR"], async () => {
  try {
    const response = ok(
      await prisma.page.findMany({
        where: { type: "PAGE" },
        select: {
          id: true,
          slug: true,
          layout: true,
          title: true,
          parentId: true,
          siblingOrder: true,
        },
        orderBy: [{ siblingOrder: "asc" }, { id: "asc" }],
      }),
    );
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    return oops(error);
  }
});

export const PUT = withAuth(
  ["ADMIN", "EDITOR"],
  async (request, _context, { session }) => {
    const parsed = PageHierarchyMutationSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (!parsed.success) {
      return bad("Invalid Page hierarchy request");
    }

    const { id, parentId, siblingOrder } = parsed.data;

    try {
      const response = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261122::bigint)`;
        const refusal = await moveRefusal(tx, parsed.data);

        if (refusal) {
          return refusal;
        }

        await tx.page.update({
          where: { id },
          data: { parentId, siblingOrder },
        });

        return ok({ id, parentId, siblingOrder });
      });

      if (response.ok) {
        writeServerLog("api", "page.hierarchy.updated", {
          ...apiLogContext(),
          actorId: session.user.id,
          targetId: id,
        });
      }

      return response;
    } catch (error) {
      return oops(error);
    }
  },
  "settings",
);

type PageHierarchyMutation = z.infer<typeof PageHierarchyMutationSchema>;

/** The move is checked against the locked current row; a refusal is returned, and no change is made. */
async function moveRefusal(
  tx: Prisma.TransactionClient,
  move: PageHierarchyMutation,
): Promise<Response | null> {
  const current = await tx.page.findFirst({
    where: { id: move.id, type: "PAGE" },
  });

  if (!current) {
    return notfound();
  }

  if (
    current.parentId !== move.previousParentId ||
    current.siblingOrder !== move.previousSiblingOrder
  ) {
    return conflict("Page hierarchy changed. Reload before saving.");
  }

  if (move.parentId && isProtectedRootPage(current)) {
    return bad("Protected system pages must remain at the root");
  }

  const ancestry = await ancestorSegments(
    tx,
    move.id,
    current.slug,
    move.parentId,
  );

  if (!ancestry.ok) {
    return ancestry.response;
  }

  if (move.parentId && !isPagePath(ancestry.segments)) {
    return bad("The Page path conflicts with a reserved route");
  }

  if (await reachesMaxDepth(tx, move.id, ancestry.segments.length)) {
    return bad("This move would exceed the maximum Page depth");
  }

  return null;
}

/** Home and the posts index keep their identity, so they stay at the root and cannot gain children. */
function isProtectedRootPage(page: { layout: string; slug: string }) {
  return (
    page.layout === "HOME" || (page.layout === "POSTS" && page.slug === "posts")
  );
}

type Ancestry =
  | { ok: true; segments: string[] }
  | { ok: false; response: Response };

/** Walks the parent chain from the moved page to the root, refusing cycles, over-deep chains and protected parents. */
async function ancestorSegments(
  tx: Prisma.TransactionClient,
  id: string,
  slug: string,
  parentId: string | null | undefined,
): Promise<Ancestry> {
  const segments = [slug];
  const visited = new Set([id]);
  let nextParent = parentId;

  while (nextParent) {
    if (visited.has(nextParent) || segments.length >= maxPageDepth) {
      return { ok: false, response: bad("Invalid Page hierarchy") };
    }

    const parent = await tx.page.findFirst({
      where: { id: nextParent, type: "PAGE" },
      select: { slug: true, parentId: true, layout: true },
    });

    if (!parent) {
      return { ok: false, response: bad("Parent Page was not found") };
    }

    if (isProtectedRootPage(parent)) {
      return {
        ok: false,
        response: bad("Protected system pages cannot have child pages"),
      };
    }

    visited.add(nextParent);
    segments.unshift(parent.slug);
    nextParent = parent.parentId;
  }

  return { ok: true, segments };
}

/** A move is refused when the moved page's descendants would extend beyond the maximum depth. */
async function reachesMaxDepth(
  tx: Prisma.TransactionClient,
  id: string,
  depth: number,
) {
  let descendants = [id];

  for (
    let level = depth;
    descendants.length && level <= maxPageDepth;
    level++
  ) {
    const children = await tx.page.findMany({
      where: { parentId: { in: descendants }, type: "PAGE" },
      select: { id: true },
    });
    descendants = children.map((child) => child.id);
  }

  return descendants.length > 0;
}
