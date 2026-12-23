// @vitest-environment node
import { TagWithUsageSchema } from "@nextpress/shared/api-contracts";
import { describe, expect, it, vi } from "vitest";

import { DELETE as deleteAdminTag } from "@/app/api/admin/tags/[id]/route";
import { GET as listAdminTags } from "@/app/api/admin/tags/route";
import { GET as listPages } from "@/app/api/pages/route";
import {
  GET as readLinks,
  PUT as replaceTags,
} from "@/app/api/tags/link/route";
import { DELETE as deleteTag } from "@/app/api/tags/route";
import {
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

describe("admin taxonomy loading", () => {
  it("requires an authorized account for a paginated category list", async () => {
    state.role = "SUBSCRIBER";
    const response = await listAdminTags(
      new Request("http://localhost/api/admin/tags?type=CATEGORY"),
      context(""),
    );

    expect(response.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(["ADMIN", "EDITOR", "AUTHOR"] as const)(
    "loads tags and post usage counts for %s",
    async (allowedRole) => {
      state.role = allowedRole;
      prisma.taxonomy.findMany.mockResolvedValue([
        { id: "unused", name: "Unused", slug: "unused", _count: { pages: 0 } },
        { id: "one", name: "One", slug: "one", _count: { pages: 1 } },
        { id: "many", name: "Many", slug: "many", _count: { pages: 3 } },
      ]);
      const response = await listAdminTags(request(), { params: {} });
      expect(response.status).toBe(200);
      expect(
        TagWithUsageSchema.array().safeParse(await response.clone().json())
          .success,
      ).toBe(true);
      expect(await response.json()).toEqual([
        { id: "unused", name: "Unused", slug: "unused", usedCount: 0 },
        { id: "one", name: "One", slug: "one", usedCount: 1 },
        { id: "many", name: "Many", slug: "many", usedCount: 3 },
      ]);
      expect(prisma.taxonomy.findMany).toHaveBeenCalledWith({
        where: { type: "TAG" },
        orderBy: { name: "asc" },
        take: 500,
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { pages: { where: { page: { type: "POST" } } } } },
        },
      });
    },
  );

  it.each([null, "SUBSCRIBER"] as const)(
    "rejects taxonomy reads for role %s before querying tags",
    async (rejectedRole) => {
      state.role = rejectedRole;
      const response = await listAdminTags(request(), { params: {} });
      expect(response.status).toBe(rejectedRole ? 403 : 401);
      expect(await response.json()).toEqual({
        error: rejectedRole ? "Forbidden" : "Unauthorized",
      });
      expect(prisma.taxonomy.findMany).not.toHaveBeenCalled();
    },
  );

  it("returns a stable server error when loading fails", async () => {
    state.role = "ADMIN";
    prisma.taxonomy.findMany.mockRejectedValue(
      new Error("private database details"),
    );
    const response = await listAdminTags(request(), { params: {} });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Unexpected error" });
  });
});

describe("parent and taxonomy access boundaries", () => {
  it.each([
    "?page=0",
    "?page=-1",
    "?page=1x",
    "?page=Infinity",
    "?limit=101",
    "?page=2&page=3",
  ])("rejects invalid pagination %s before querying", async (query) => {
    expect((await listPages(request("GET", undefined, query))).status).toBe(
      400,
    );
    expect(prisma.page.findMany).not.toHaveBeenCalled();
  });

  it("bounds pagination and accepts the maximum page size", async () => {
    expect(
      (await listPages(request("GET", undefined, "?page=2&limit=100"))).status,
    ).toBe(200);
    expect(prisma.page.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 100, take: 100 }),
    );
  });

  it("rejects unknown selectors and bounds parent selector results", async () => {
    expect(
      (await listPages(request("GET", undefined, "?select=all"))).status,
    ).toBe(400);
    expect(prisma.page.findMany).not.toHaveBeenCalled();
    await listPages(request("GET", undefined, "?select=parent"));
    expect(prisma.page.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 500 }),
    );
  });
  it("does not enumerate drafts or posts in the public parent selector", async () => {
    const response = await listPages(
      request("GET", undefined, "?select=parent"),
    );
    expect(await response.json()).toEqual([
      expect.objectContaining({ id: "page-live" }),
    ]);
    expect(prisma.page.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          type: "PAGE",
          status: "PUBLISHED",
          OR: [
            { publishedAt: null },
            { publishedAt: { lte: expect.any(Date) } },
          ],
        },
      }),
    );
  });

  it("hides taxonomy associations of drafts from public readers", async () => {
    expect(
      (await readLinks(request("GET", undefined, "?entityId=page-draft")))
        .status,
    ).toBe(404);
    expect(prisma.pageOnTaxonomy.findMany).not.toHaveBeenCalled();
    expect(
      (await readLinks(request("GET", undefined, "?entityId=page-live")))
        .status,
    ).toBe(200);
  });

  it("rejects author relinking of someone else's content", async () => {
    state.role = "AUTHOR";
    expect(
      (
        await replaceTags(
          request("PUT", { tagIds: ["tag-1"] }, "?entityId=other-page"),
          context(""),
        )
      ).status,
    ).toBe(403);
    expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
  });

  it.each(["AUTHOR", "EDITOR", "ADMIN"] as const)(
    "allows %s to link tags within content scope and preserves categories",
    async (viewer) => {
      state.role = viewer;
      expect(
        (
          await replaceTags(
            request("PUT", { tagIds: ["tag-1"] }, "?entityId=page-draft"),
            context(""),
          )
        ).status,
      ).toBe(200);
      expect(prisma.pageOnTaxonomy.deleteMany).toHaveBeenCalledWith({
        where: { pageId: "page-draft", taxonomy: { type: "TAG" } },
      });
      expect(prisma.pageOnTaxonomy.createMany).toHaveBeenCalledWith({
        data: [{ pageId: "page-draft", taxonomyId: "tag-1" }],
        skipDuplicates: true,
      });
    },
  );

  it.each([
    { ids: ["category-1"] },
    { ids: ["missing"] },
    { ids: ["tag-1", "category-1"] },
    { ids: [5] },
    { ids: "tag-1" },
    { ids: ["tag-1", "tag-1"] },
    { ids: ["x".repeat(65)] },
    { ids: Array.from({ length: 101 }, (_, index) => `tag-${index}`) },
  ])("rejects invalid links before destructive writes: %j", async ({ ids }) => {
    state.role = "ADMIN";
    expect(
      (
        await replaceTags(
          request("PUT", { tagIds: ids }, "?entityId=page-draft"),
          context(""),
        )
      ).status,
    ).toBe(400);
    expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
    expect(prisma.pageOnTaxonomy.createMany).not.toHaveBeenCalled();
  });

  it("empty tag replacement preserves category associations", async () => {
    state.role = "AUTHOR";
    expect(
      (
        await replaceTags(
          request("PUT", [], "?entityId=page-draft"),
          context(""),
        )
      ).status,
    ).toBe(200);
    expect(prisma.pageOnTaxonomy.deleteMany).toHaveBeenCalledWith({
      where: { pageId: "page-draft", taxonomy: { type: "TAG" } },
    });
    expect(prisma.pageOnTaxonomy.createMany).not.toHaveBeenCalled();
  });

  it.each(["public", "admin"])(
    "cannot delete CATEGORY through the %s TAG endpoint",
    async (endpoint) => {
      state.role = "ADMIN";
      prisma.taxonomy.delete.mockImplementation(
        async ({ where }: { where: { id: string; type: string } }) => {
          if (where.id === "category-1" && where.type === "TAG") {
            throw { code: "P2025" };
          }

          return { id: where.id, type: "CATEGORY" };
        },
      );
      const response =
        endpoint === "public"
          ? await deleteTag(
              request("DELETE", undefined, "?id=category-1"),
              context(""),
            )
          : await deleteAdminTag(request("DELETE"), context("category-1"));
      expect(response.status).toBe(404);
      expect(prisma.taxonomy.delete).toHaveBeenCalledWith({
        where: { id: "category-1", type: "TAG" },
      });
    },
  );

  it.each(["EDITOR", "ADMIN"] as const)(
    "allows %s to delete TAG records",
    async (viewer) => {
      state.role = viewer;
      prisma.taxonomy.delete.mockResolvedValue({
        id: "tag-1",
        type: "TAG",
        name: "Tag",
        slug: "tag",
      });
      expect(
        (
          await deleteTag(
            request("DELETE", undefined, "?id=tag-1"),
            context(""),
          )
        ).status,
      ).toBe(200);
    },
  );

  it("requires an unreferenced category for explicit Admin category deletion", async () => {
    state.role = "EDITOR";
    prisma.taxonomy.deleteMany.mockResolvedValue({ count: 0 });
    prisma.taxonomy.findUnique.mockResolvedValue({ id: "category-1" });

    const response = await deleteAdminTag(
      request("DELETE", undefined, "?type=CATEGORY"),
      context("category-1"),
    );

    expect(response.status).toBe(409);
    expect(prisma.taxonomy.deleteMany).toHaveBeenCalledWith({
      where: {
        id: "category-1",
        type: "CATEGORY",
        pages: { none: {} },
        Page: { none: {} },
        back_ContentRevisionTaxonomy_target: { none: {} },
        privateWorkingReferences: { none: {} },
      },
    });
    expect(prisma.taxonomy.delete).not.toHaveBeenCalled();
  });

  it("denies global tag deletion to authors", async () => {
    state.role = "AUTHOR";
    expect(
      (await deleteTag(request("DELETE", undefined, "?id=tag-1"), context("")))
        .status,
    ).toBe(403);
    expect(
      (await deleteAdminTag(request("DELETE"), context("tag-1"))).status,
    ).toBe(403);
    expect(prisma.taxonomy.delete).not.toHaveBeenCalled();
  });
});
