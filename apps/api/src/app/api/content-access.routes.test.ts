// @vitest-environment node
import {
  EditorialPostSchema,
  EditorialPageSchema,
  ContentListSchema,
  ContentRecordSchema,
} from "@nextpress/shared/api-contracts";
import { describe, expect, it, vi } from "vitest";

import {
  GET as readPage,
  PUT as updatePage,
  DELETE as deletePage,
} from "@/app/api/pages/[id]/route";
import { GET as listPages, POST as createPage } from "@/app/api/pages/route";
import {
  GET as readPost,
  PUT as updatePost,
  DELETE as deletePost,
} from "@/app/api/post/[id]/route";
import { GET as listPosts, POST as createPost } from "@/app/api/post/route";
import { GET as readLinks } from "@/app/api/tags/link/route";
import {
  content,
  context,
  prisma,
  registerContentAccessHarness,
  request,
  state,
} from "@/lib/testing/content-access.harness";

import type { BetterAuthOptions } from "better-auth";

vi.mock("@nextpress/db/src/client", async () => ({
  prisma: (await import("@/lib/testing/content-access.harness")).prisma,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("better-auth", async () => {
  const { configureAuth, session } =
    await import("@/lib/testing/content-access.harness");

  return {
    betterAuth: (options: BetterAuthOptions) => {
      configureAuth(options);

      return { api: { getSession: session } };
    },
  };
});
vi.mock("better-auth/adapters/prisma", () => ({ prismaAdapter: vi.fn() }));
vi.mock("better-auth/next-js", () => ({ nextCookies: vi.fn() }));

registerContentAccessHarness();

export const routes = [
  {
    type: "PAGE",
    prefix: "page",
    list: listPages,
    read: readPage,
    create: createPage,
    update: updatePage,
    delete: deletePage,
  },
  {
    type: "POST",
    prefix: "post",
    list: listPosts,
    read: readPost,
    create: createPost,
    update: updatePost,
    delete: deletePost,
  },
] as const;

describe.each(routes)(
  "$type content authorization",
  ({ type, prefix, list, read, create, update, delete: remove }) => {
    it.each([null, "SUBSCRIBER"] as const)(
      "lists only published content for %s",
      async (viewer) => {
        state.role = viewer;
        const response = await list(request());
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(ContentListSchema.safeParse(body).success).toBe(true);
        expect(body).toMatchObject({
          items: [{ id: `${prefix}-live` }],
          total: 1,
        });
        const where = {
          type,
          status: "PUBLISHED",
          OR: [
            { publishedAt: null },
            { publishedAt: { lte: expect.any(Date) } },
          ],
        };
        expect(prisma.page.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where }),
        );
        expect(prisma.page.count).toHaveBeenCalledWith({ where });
      },
    );

    it.each(["status=unknown", "sort=content", "direction=asc&direction=desc"])(
      "rejects invalid list filters (%s) before querying content",
      async (query) => {
        state.role = "ADMIN";
        const response = await list(
          new Request("http://localhost/api/list?" + query),
        );

        expect(response.status).toBe(400);
        expect(prisma.page.findMany).not.toHaveBeenCalled();
      },
    );

    it.each(["id", "slug"])(
      "hides drafts from anonymous lookup by %s",
      async (lookup) => {
        const ref = `${prefix}-draft${lookup === "slug" ? "-slug" : ""}`;
        const response = await read(request(), context(ref));
        expect(response.status).toBe(404);
        expect(prisma.pageOnTaxonomy.findMany).not.toHaveBeenCalled();

        for (const [args] of prisma.page.findUnique.mock.calls) {
          expect(args.where.status).toBe("PUBLISHED");
        }
      },
    );

    it.each([null, "SUBSCRIBER", "AUTHOR"] as const)(
      "hides others' scheduled content from %s across read routes",
      async (viewer) => {
        state.role = viewer;
        state.records.push({
          ...content(`${prefix}-scheduled`, type, "PUBLISHED", "other-author"),
          publishedAt: new Date("2999-01-01T00:00:00Z"),
        });

        const listing = await (await list(request())).json();
        expect(listing.items).not.toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: `${prefix}-scheduled` }),
          ]),
        );
        expect(listing.total).toBe(viewer === "AUTHOR" ? 2 : 1);

        for (const ref of [`${prefix}-scheduled`, `${prefix}-scheduled-slug`]) {
          expect((await read(request(), context(ref))).status).toBe(404);
        }

        expect(
          (
            await readLinks(
              request("GET", undefined, `?entityId=${prefix}-scheduled`),
            )
          ).status,
        ).toBe(404);

        if (type === "PAGE") {
          const parents = await (
            await listPages(request("GET", undefined, "?select=parent"))
          ).json();
          expect(parents).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: `${prefix}-scheduled` }),
            ]),
          );
        }
      },
    );

    it.each(["AUTHOR", "EDITOR", "ADMIN"] as const)(
      "preserves scheduled content access for %s with editing rights",
      async (viewer) => {
        state.role = viewer;
        state.records.push({
          ...content(
            `${prefix}-scheduled`,
            type,
            "PUBLISHED",
            viewer === "AUTHOR" ? "author-1" : "other-author",
          ),
          publishedAt: new Date("2999-01-01T00:00:00Z"),
        });

        expect(
          (await read(request(), context(`${prefix}-scheduled`))).status,
        ).toBe(200);
        const listing = await (await list(request())).json();
        expect(listing.items).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: `${prefix}-scheduled` }),
          ]),
        );
      },
    );

    it.each(["id", "slug"])(
      "keeps published lookup by %s working",
      async (lookup) => {
        const response = await read(
          request(),
          context(`${prefix}-live${lookup === "slug" ? "-slug" : ""}`),
        );
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(
          (prefix === "post"
            ? EditorialPostSchema
            : EditorialPageSchema
          ).safeParse(body.item).success,
        ).toBe(true);
        expect(body).toMatchObject({ item: { title: `${prefix}-live` } });
        expect(prisma.pageOnTaxonomy.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { pageId: `${prefix}-live` } }),
        );
      },
    );

    it("limits author draft reads to their own content", async () => {
      state.role = "AUTHOR";
      expect((await read(request(), context(`${prefix}-draft`))).status).toBe(
        200,
      );
      expect((await read(request(), context(`other-${prefix}`))).status).toBe(
        404,
      );
      expect(await (await list(request())).json()).toMatchObject({ total: 2 });
    });

    it.each(["EDITOR", "ADMIN"] as const)(
      "allows %s to read, edit, publish, and delete others' content",
      async (viewer) => {
        state.role = viewer;
        expect((await read(request(), context(`other-${prefix}`))).status).toBe(
          200,
        );
        expect(await (await list(request())).json()).toMatchObject({
          total: 3,
        });
        expect(
          (
            await update(
              request("PUT", {
                expectedVersion: 0,
                title: "Edited",
                status: "PUBLISHED",
              }),
              context(`other-${prefix}`),
            )
          ).status,
        ).toBe(200);
        expect(
          (await remove(request("DELETE"), context(`other-${prefix}`))).status,
        ).toBe(200);
        expect(prisma.page.delete).toHaveBeenCalledWith({
          where: { id: `other-${prefix}`, type },
        });
      },
    );

    it.each([
      { title: "Stolen" },
      { status: "PUBLISHED" },
      { status: "DRAFT" },
      { tagIds: ["tag-1"] },
    ])(
      "rejects author changes to another author's content: %j",
      async (body) => {
        state.role = "AUTHOR";
        expect(
          (await update(request("PUT", body), context(`other-${prefix}`)))
            .status,
        ).toBe(403);
        expect(prisma.page.update).not.toHaveBeenCalled();
        expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
      },
    );

    it("rejects unversioned and stale saves without overwriting content", async () => {
      state.role = "AUTHOR";
      const target = context(`${prefix}-draft`);
      expect(
        (await update(request("PUT", { title: "Unversioned" }), target)).status,
      ).toBe(400);
      expect(
        (
          await update(
            request("PUT", { title: "First", expectedVersion: 0 }),
            target,
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await update(
            request("PUT", { title: "Stale", expectedVersion: 0 }),
            target,
          )
        ).status,
      ).toBe(409);
      expect(
        state.records.find((item) => item.id === `${prefix}-draft`)?.title,
      ).toBe("First");
    });

    it.each(["P5501", "P5502", "P5503"])(
      "returns a sanitized maintenance conflict for %s",
      async (code) => {
        state.role = "AUTHOR";
        prisma.page.update.mockRejectedValueOnce({
          meta: { driverAdapterError: { cause: { originalCode: code } } },
        });
        const response = await update(
          request("PUT", { expectedVersion: 0, title: "Held edit" }),
          context(`${prefix}-draft`),
        );
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          error: "Content maintenance conflict; retry after maintenance",
        });
        expect(
          state.records.find((item) => item.id === `${prefix}-draft`)?.title,
        ).not.toBe("Held edit");
      },
    );

    it("allows owner editing, publishing, and unpublishing without clearing omitted tags", async () => {
      state.role = "AUTHOR";

      for (const [expectedVersion, status] of [
        "PUBLISHED",
        "DRAFT",
      ].entries()) {
        expect(
          (
            await update(
              request("PUT", { expectedVersion, title: "Own edit", status }),
              context(`${prefix}-draft`),
            )
          ).status,
        ).toBe(200);
      }

      expect(prisma.page.update).toHaveBeenCalledWith({
        where: {
          id: `${prefix}-draft`,
          type,
          authorId: "author-1",
          workingVersion: 1,
        },
        data: {
          title: "Own edit",
          status: "DRAFT",
          publishedAt: expect.any(Date),
          workingVersion: { increment: 1 },
        },
      });
      expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
      expect(
        (await remove(request("DELETE"), context(`${prefix}-draft`))).status,
      ).toBe(403);
    });

    it.each([null, "SUBSCRIBER"] as const)(
      "denies mutations to %s",
      async (viewer) => {
        state.role = viewer;
        const status = viewer ? 403 : 401;
        expect((await create(request("POST", {}), context(""))).status).toBe(
          status,
        );
        expect(
          (
            await update(
              request("PUT", { expectedVersion: 0, title: "No" }),
              context(`${prefix}-live`),
            )
          ).status,
        ).toBe(status);
        expect(
          (await remove(request("DELETE"), context(`${prefix}-live`))).status,
        ).toBe(status);
        expect(prisma.page.update).not.toHaveBeenCalled();
      },
    );

    it("creates content for the authenticated author, ignoring browser ownership", async () => {
      state.role = "AUTHOR";
      const response = await create(
        request("POST", {
          type,
          status: "PUBLISHED",
          title: "New",
          slug: "new",
          authorId: "other-author",
        }),
        context(""),
      );
      expect(response.status).toBe(201);
      expect(
        ContentRecordSchema.safeParse(await response.clone().json()).success,
      ).toBe(true);
      expect(prisma.page.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ authorId: "author-1", type }),
        }),
      );
    });

    it("rejects wrong record types and explicit type transitions before writes", async () => {
      state.role = "ADMIN";
      const otherType = type === "PAGE" ? "POST" : "PAGE";
      const otherPrefix = prefix === "page" ? "post" : "page";
      expect(
        (
          await update(
            request("PUT", { expectedVersion: 0, title: "No" }),
            context(`${otherPrefix}-draft`),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await update(
            request("PUT", { expectedVersion: 0, type: otherType }),
            context(`${prefix}-draft`),
          )
        ).status,
      ).toBe(400);
      expect(
        (await remove(request("DELETE"), context(`${otherPrefix}-draft`)))
          .status,
      ).toBe(404);
      expect(
        (
          await create(
            request("POST", {
              type: otherType,
              status: "DRAFT",
              title: "No",
              slug: "new",
            }),
            context(""),
          )
        ).status,
      ).toBe(400);
      expect(prisma.page.update).not.toHaveBeenCalled();
      expect(prisma.page.delete).not.toHaveBeenCalled();
      expect(prisma.page.create).not.toHaveBeenCalled();
    });

    it("rejects category and missing tag IDs before creating or updating content", async () => {
      state.role = "AUTHOR";

      for (const tagId of ["category-1", "missing"]) {
        expect(
          (
            await update(
              request("PUT", {
                expectedVersion: 0,
                title: "No",
                tagIds: [tagId],
              }),
              context(`${prefix}-draft`),
            )
          ).status,
        ).toBe(400);
        expect(
          (
            await create(
              request("POST", {
                type,
                status: "DRAFT",
                title: "No",
                slug: "new",
                tagIds: [tagId],
              }),
              context(""),
            )
          ).status,
        ).toBe(400);
      }

      expect(prisma.page.update).not.toHaveBeenCalled();
      expect(prisma.page.create).not.toHaveBeenCalled();
      expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
    });
  },
);
