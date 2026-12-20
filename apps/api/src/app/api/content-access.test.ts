import {
  TagWithUsageSchema,
  EditorialPostSchema,
  EditorialPageSchema,
  ContentListSchema,
  ContentRecordSchema,
} from "@nextpress/shared/api-contracts";
import {
  EMPTY_RICH_CONTENT,
  serializeRichContent,
} from "@nextpress/shared/content";
import {
  newRequestId,
  requestIdHeader,
  setUpstreamRequestId,
} from "@nextpress/shared/request-correlation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAuth, getSessionWithRole } from "@/lib/auth/auth-server";
import { actionLimits } from "@/lib/security/rate-limit.server";

import { PUT as updateSettings } from "./admin/settings/route";
import { DELETE as deleteAdminTag } from "./admin/tags/[id]/route";
import { GET as listAdminTags } from "./admin/tags/route";
import { PATCH as updateUserRole } from "./admin/users/[id]/role/route";
import { DELETE as deleteUser } from "./admin/users/[id]/route";
import { POST as createUser } from "./admin/users/create/route";
import { PATCH as patchMediaMetadata } from "./media/[id]/metadata/route";
import { GET as browseMedia } from "./media/library/route";
import { POST as uploadMedia } from "./media/route";
import {
  PATCH as transitionRevision,
  POST as savePageRevision,
} from "./pages/[id]/revisions/route";
import {
  GET as readPage,
  PUT as updatePage,
  DELETE as deletePage,
} from "./pages/[id]/route";
import { GET as listPages, POST as createPage } from "./pages/route";
import {
  GET as readPost,
  PUT as updatePost,
  DELETE as deletePost,
} from "./post/[id]/route";
import { GET as listPosts, POST as createPost } from "./post/route";
import {
  GET as loadPrivateDraft,
  PUT as savePrivateDraft,
} from "./private-drafts/[id]/route";
import { GET as readLinks, PUT as replaceTags } from "./tags/link/route";
import { POST as createTag, DELETE as deleteTag } from "./tags/route";

import type { BetterAuthOptions } from "better-auth";

import type { RoleName } from "@/lib/auth/roles";

const { prisma, session, configureAuth } = vi.hoisted(() => ({
  prisma: {
    page: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    taxonomy: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    pageOnTaxonomy: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    pageRevision: { findFirst: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn(), updateMany: vi.fn() },
    role: { findUniqueOrThrow: vi.fn() },
    oAuthProvider: { findMany: vi.fn() },
    siteSettings: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  session: vi.fn(),
  configureAuth: vi.fn<(options: BetterAuthOptions) => unknown>(),
}));

vi.mock("@nextpress/db/src/client", () => ({ prisma }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("better-auth", () => ({
  betterAuth: (options: BetterAuthOptions) => {
    configureAuth(options);

    return { api: { getSession: session } };
  },
}));
vi.mock("better-auth/adapters/prisma", () => ({ prismaAdapter: vi.fn() }));
vi.mock("better-auth/next-js", () => ({ nextCookies: vi.fn() }));

type Content = ReturnType<typeof content>;
type Filter = {
  id?: string;
  slug?: string;
  type?: string;
  status?: string;
  authorId?: string;
  workingVersion?: number;
  publishedAt?: null | { lte: Date };
  OR?: Filter[];
};
let records: Content[];
let role: RoleName | null;

const revisionPageId = "c123456789012345678901230";
const savedRevisionId = "c123456789012345678901231";
const sourceRevisionId = "c123456789012345678901232";
const revisionActorId = "c123456789012345678901233";
const revisionSnapshot = {
  title: "Revision",
  slug: "revision",
  content: EMPTY_RICH_CONTENT,
  excerpt: EMPTY_RICH_CONTENT,
  layout: "STANDARD",
  pageDocument: null,
};

describe("legacy revision audit", () => {
  const persisted = {
    ...revisionSnapshot,
    pageId: revisionPageId,
    id: savedRevisionId,
  };

  function revisionTransaction() {
    return {
      $executeRaw: vi.fn(),
      page: {
        findFirst: vi.fn().mockResolvedValue({ status: "DRAFT" }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: revisionPageId }),
      },
      media: { count: vi.fn().mockResolvedValue(0) },
      pageRevision: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ ...revisionSnapshot, id: sourceRevisionId }),
        create: vi.fn().mockResolvedValue(persisted),
      },
    };
  }

  it.each(["save", "restore", "publish", "unpublish"] as const)(
    "logs the committed revision identity for %s",
    async (action) => {
      role = "EDITOR";
      session.mockResolvedValue({ user: { id: revisionActorId } });
      const tx = revisionTransaction();
      const info = vi.spyOn(console, "info").mockImplementation(() => {});

      prisma.$transaction.mockImplementation(async (run) => {
        const result: unknown = await run(tx);
        expect(info).not.toHaveBeenCalled();

        return result;
      });

      try {
        const ctx = context(revisionPageId);
        const response =
          action === "save"
            ? await savePageRevision(
                request("POST", { ...revisionSnapshot, expectedVersion: 4 }),
                ctx,
              )
            : await transitionRevision(
                request("PATCH", {
                  action,
                  expectedVersion: 4,
                  revisionId: sourceRevisionId,
                }),
                ctx,
              );

        const createsRevision = action === "save" || action === "restore";
        expect(response.status).toBe(action === "save" ? 201 : 200);
        expect(await response.json()).toEqual(
          createsRevision ? persisted : { id: revisionPageId },
        );
        expect(info).toHaveBeenCalledTimes(1);
        const event = JSON.parse(info.mock.calls[0][0]);
        expect(event).toMatchObject({
          event: action === "save" ? "revision.saved" : "revision.transition",
          requestId: response.headers.get(requestIdHeader),
          actorId: revisionActorId,
          targetId: revisionPageId,
          ...(action === "save" ? {} : { action }),
          ...(createsRevision
            ? { revisionId: savedRevisionId }
            : { sourceRevisionId }),
        });
        expect(event).not.toHaveProperty(
          createsRevision ? "sourceRevisionId" : "revisionId",
        );
      } finally {
        info.mockRestore();
      }
    },
  );

  it.each([
    ["unauthenticated", 401],
    ["forbidden", 403],
    ["invalid", 400],
    ["stale", 409],
    ["rollback", 500],
  ])("does not log a successful revision after %s", async (failure, status) => {
    role = failure === "forbidden" ? "SUBSCRIBER" : "EDITOR";
    const tx = revisionTransaction();

    if (failure === "unauthenticated") {
      session.mockResolvedValue(null);
    }

    if (failure === "stale") {
      tx.page.updateMany.mockResolvedValue({ count: 0 });
    }

    prisma.$transaction.mockImplementation(async (run) => {
      const result: unknown = await run(tx);

      if (failure === "rollback") {
        throw new Error("Commit failed");
      }

      return result;
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    try {
      const response = await transitionRevision(
        request("PATCH", {
          action: failure === "invalid" ? "invalid" : "restore",
          expectedVersion: 4,
          revisionId: sourceRevisionId,
        }),
        context(revisionPageId),
      );
      expect(response.status).toBe(status);
      expect(info).not.toHaveBeenCalled();
    } finally {
      info.mockRestore();
    }
  });
});

function content(
  id: string,
  type: "PAGE" | "POST",
  status: "DRAFT" | "PUBLISHED",
  authorId = "author-1",
) {
  return {
    id,
    type,
    status,
    authorId,
    slug: `${id}-slug`,
    title: id,
    content: "",
    excerpt: "",
    layout: "STANDARD" as const,
    cover: null,
    gallery: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    coverId: null,
    viewCount: 0,
    uniqueViewCount: 0,
    workingVersion: 0,
    pageDocument: null,
    likeCount: 0,
    lastViewedAt: null,
    publishedAt: null as Date | null,
    parentId: null,
    inHeaderMenu: false,
    inFooterMenu: false,
    listingKind: null,
    listingTaxonomyId: null,
    eventStart: null,
    eventEnd: null,
    eventLocation: null,
    registrationUrl: null,
    redirectTo: null,
  };
}

function matches(item: Content, where: Filter): boolean {
  const { OR, publishedAt, ...fields } = where;

  return (
    Object.entries(fields).every(
      ([key, value]) => item[key as keyof Content] === value,
    ) &&
    (publishedAt === undefined ||
      (publishedAt === null
        ? item.publishedAt === null
        : item.publishedAt !== null && item.publishedAt <= publishedAt.lte)) &&
    (!OR || OR.some((condition) => matches(item, condition)))
  );
}

function request(method = "GET", body?: unknown, query = "") {
  return new Request(`http://localhost:49101/api/test${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      origin: "http://localhost:49101",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("media management authorization", () => {
  it.each([
    { viewer: null, status: 401 },
    { viewer: "SUBSCRIBER" as const, status: 403 },
  ])(
    "denies browsing, upload and metadata changes with status $status",
    async ({ viewer, status }) => {
      role = viewer;
      const ctx = context("asset");

      expect((await browseMedia(request(), ctx)).status).toBe(status);
      expect((await uploadMedia(request("POST", {}), ctx)).status).toBe(status);
      expect(
        (
          await patchMediaMetadata(
            request("PATCH", {
              alt: "New alt",
              caption: null,
              description: null,
            }),
            ctx,
          )
        ).status,
      ).toBe(status);
    },
  );

  it("rejects duplicate pagination parameters before querying assets", async () => {
    role = "AUTHOR";
    const response = await browseMedia(
      request("GET", undefined, "?page=1&page=2"),
      context(""),
    );

    expect(response.status).toBe(400);
  });
});

beforeEach(() => {
  actionLimits.clear();
  vi.resetAllMocks();
  role = null;
  records = [
    content("page-draft", "PAGE", "DRAFT"),
    content("page-live", "PAGE", "PUBLISHED"),
    content("post-draft", "POST", "DRAFT"),
    content("post-live", "POST", "PUBLISHED"),
    content("other-page", "PAGE", "DRAFT", "other-author"),
    content("other-post", "POST", "DRAFT", "other-author"),
  ];
  session.mockImplementation(async () =>
    role ? { user: { id: "author-1" } } : null,
  );
  prisma.user.findUnique.mockImplementation(async () => ({
    roleId: "role-id",
    role: { name: role },
  }));
  prisma.role.findUniqueOrThrow.mockResolvedValue({ id: "subscriber-role" });
  prisma.oAuthProvider.findMany.mockResolvedValue([]);
  prisma.page.findUnique.mockImplementation(
    async ({ where }: { where: Filter }) =>
      records.find((item) => matches(item, where)) ?? null,
  );
  prisma.page.findFirst.mockImplementation(
    async ({ where }: { where: Filter }) =>
      records.find((item) => matches(item, where)) ?? null,
  );
  prisma.page.findMany.mockImplementation(
    async ({ where }: { where: Filter }) =>
      records.filter((item) => matches(item, where)),
  );
  prisma.page.count.mockImplementation(
    async ({ where }: { where: Filter }) =>
      records.filter((item) => matches(item, where)).length,
  );
  prisma.page.findUniqueOrThrow.mockImplementation(
    async ({ where }: { where: Filter }) => {
      const item = records.find((item) => matches(item, where));

      if (!item) {
        throw new Error("Record not found");
      }

      return item;
    },
  );
  prisma.page.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: Filter;
      data: Omit<Partial<Content>, "workingVersion"> & {
        workingVersion?: { increment: number };
      };
    }) => {
      const item = records.find((item) => matches(item, where));

      if (!item) {
        throw Object.assign(new Error("Record not found"), { code: "P2025" });
      }

      const { workingVersion, ...fields } = data;
      Object.assign(item, fields);

      if (workingVersion) {
        item.workingVersion += workingVersion.increment;
      }

      return item;
    },
  );
  prisma.page.create.mockImplementation(async ({ data }: { data: Content }) => {
    const item = {
      ...content("created", data.type, data.status),
      ...data,
      layout: data.layout ?? "STANDARD",
      inHeaderMenu: data.inHeaderMenu ?? false,
      inFooterMenu: data.inFooterMenu ?? false,
    };
    records.push(item);

    return item;
  });
  prisma.taxonomy.findMany.mockImplementation(
    async ({ where }: { where: { id: { in: string[] }; type: string } }) =>
      where.type === "TAG" && where.id.in.includes("tag-1")
        ? [{ id: "tag-1" }]
        : [],
  );
  prisma.pageOnTaxonomy.findMany.mockResolvedValue([]);
  prisma.$transaction.mockImplementation(
    async (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );
  prisma.siteSettings.findUnique.mockResolvedValue({
    defaultUserRole: "ADMIN",
  });
});

const routes = [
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

describe("private draft admission through real auth middleware", () => {
  it.each([null, "SUBSCRIBER"] as const)(
    "rejects private reads and writes for %s",
    async (viewer) => {
      role = viewer;
      expect(
        (await loadPrivateDraft(request(), context("page-live"))).status,
      ).toBe(viewer === null ? 401 : 403);
      expect(
        (await savePrivateDraft(request("PUT", {}), context("page-live")))
          .status,
      ).toBe(viewer === null ? 401 : 403);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it("fails closed for authorized users before content access when disabled", async () => {
    role = "ADMIN";
    const response = await loadPrivateDraft(request(), context("page-live"));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Private editing is unavailable",
      code: "PRIVATE_DRAFT_DISABLED",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe.each([
  ["POST", createPage],
  ["PUT", updatePage],
  ["DELETE", deletePage],
  ["POST", createPost],
  ["PUT", updatePost],
  ["DELETE", deletePost],
  ["POST", createTag],
  ["DELETE", deleteTag],
  ["PUT", replaceTags],
  ["DELETE", deleteAdminTag],
  ["PUT", updateSettings],
  ["POST", createUser],
  ["DELETE", deleteUser],
  ["PATCH", updateUserRole],
  ["PUT", savePrivateDraft],
] as const)("custom mutation %s (%#)", (method, mutate) => {
  it.each([
    undefined,
    "null",
    "https://evil.example",
    "http://localhost:49101/path",
  ])(
    "rejects Origin %s before session lookup or persistence",
    async (origin) => {
      role = "ADMIN";
      const headers = new Headers({ "content-type": "application/json" });

      if (origin !== undefined) {
        headers.set("origin", origin);
      }

      expect(
        (
          await mutate(
            new Request("http://localhost:49101/api/test", {
              method,
              headers,
              body: "{}",
            }),
            context("test"),
          )
        ).status,
      ).toBe(403);
      expect(session).not.toHaveBeenCalled();
      expect(prisma.page.update).not.toHaveBeenCalled();
      expect(prisma.page.delete).not.toHaveBeenCalled();
    },
  );

  it("rejects text/plain JSON before session lookup or persistence", async () => {
    role = "ADMIN";
    expect(
      (
        await mutate(
          new Request("http://localhost:49101/api/test", {
            method,
            headers: {
              origin: "http://localhost:49101",
              "content-type": "text/plain",
            },
            body: "{}",
          }),
          context("test"),
        )
      ).status,
    ).toBe(415);
    expect(session).not.toHaveBeenCalled();
  });
});

describe.each(routes)(
  "$type content authorization",
  ({ type, prefix, list, read, create, update, delete: remove }) => {
    it.each([null, "SUBSCRIBER"] as const)(
      "lists only published content for %s",
      async (viewer) => {
        role = viewer;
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
        role = "ADMIN";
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
        role = viewer;
        records.push({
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
        role = viewer;
        records.push({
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
      role = "AUTHOR";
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
        role = viewer;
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
        role = "AUTHOR";
        expect(
          (await update(request("PUT", body), context(`other-${prefix}`)))
            .status,
        ).toBe(403);
        expect(prisma.page.update).not.toHaveBeenCalled();
        expect(prisma.pageOnTaxonomy.deleteMany).not.toHaveBeenCalled();
      },
    );

    it("rejects unversioned and stale saves without overwriting content", async () => {
      role = "AUTHOR";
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
      expect(records.find((item) => item.id === `${prefix}-draft`)?.title).toBe(
        "First",
      );
    });

    it.each(["P5501", "P5502", "P5503"])(
      "returns a sanitized maintenance conflict for %s",
      async (code) => {
        role = "AUTHOR";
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
          records.find((item) => item.id === `${prefix}-draft`)?.title,
        ).not.toBe("Held edit");
      },
    );

    it("allows owner editing, publishing, and unpublishing without clearing omitted tags", async () => {
      role = "AUTHOR";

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
        role = viewer;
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
      role = "AUTHOR";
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
      role = "ADMIN";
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
      role = "AUTHOR";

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

describe("admin taxonomy loading", () => {
  it("requires an authorized account for a paginated category list", async () => {
    role = "SUBSCRIBER";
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
      role = allowedRole;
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
      role = rejectedRole;
      const response = await listAdminTags(request(), { params: {} });
      expect(response.status).toBe(rejectedRole ? 403 : 401);
      expect(await response.json()).toEqual({
        error: rejectedRole ? "Forbidden" : "Unauthorized",
      });
      expect(prisma.taxonomy.findMany).not.toHaveBeenCalled();
    },
  );

  it("returns a stable server error when loading fails", async () => {
    role = "ADMIN";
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
    role = "AUTHOR";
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
      role = viewer;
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
    role = "ADMIN";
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
    role = "AUTHOR";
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
      role = "ADMIN";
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
      role = viewer;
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
    role = "EDITOR";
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
    role = "AUTHOR";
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

describe("authorized mutation abuse limits", () => {
  it.each(["ADMIN", "EDITOR", "AUTHOR"] as const)(
    "bounds %s content creation across page and post routes before persistence",
    async (viewer) => {
      role = viewer;

      for (let i = 0; i < 30; i++) {
        const route = i % 2 ? createPage : createPost;
        expect((await route(request("POST", {}), context(""))).status).toBe(
          400,
        );
      }

      const blocked = await createPage(request("POST", {}), context(""));
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get("retry-after")).toBeTruthy();
      expect(prisma.page.create).not.toHaveBeenCalled();
      expect((await listPages(request())).status).toBe(200);
    },
  );

  it("combines both tag deletion routes into one user budget", async () => {
    role = "ADMIN";
    prisma.taxonomy.delete.mockResolvedValue({
      id: "tag",
      type: "TAG",
      name: "Tag",
      slug: "tag",
    });

    for (let i = 0; i < 120; i++) {
      const response =
        i % 2
          ? await deleteTag(
              request("DELETE", undefined, "?id=tag"),
              context(""),
            )
          : await deleteAdminTag(request("DELETE"), context("tag"));
      expect(response.status).toBe(200);
    }

    expect(
      (await deleteAdminTag(request("DELETE"), context("tag"))).status,
    ).toBe(429);
    expect(prisma.taxonomy.delete).toHaveBeenCalledTimes(120);
  });

  it("shares user-management limits across provisioning, role changes and deletion", async () => {
    role = "ADMIN";

    for (let i = 0; i < 30; i++) {
      expect((await createUser(request("POST", {}), context(""))).status).toBe(
        400,
      );
    }

    expect(
      (
        await updateUserRole(
          request("PATCH", { role: "AUTHOR" }),
          context("user"),
        )
      ).status,
    ).toBe(429);
    expect((await deleteUser(request("DELETE"), context("user"))).status).toBe(
      429,
    );
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });
});

it("audits the completed role change exactly once with the authenticated actor and request ID", async () => {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubEnv(
    "NEXTPRESS_REQUEST_CORRELATION_SECRET",
    "test-shared-correlation-key-at-least-32-bytes",
  );
  const actorId = "c123456789012345678901234";
  const targetId = "c987654321098765432109876";
  role = "ADMIN";
  session.mockResolvedValue({
    user: { id: actorId, email: "private@example.test" },
  });
  prisma.$transaction.mockImplementation(async (run) =>
    run({
      $executeRaw: vi.fn(),
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ role: { name: "SUBSCRIBER" } }),
        update: vi
          .fn()
          .mockResolvedValue({ id: targetId, role: { name: "EDITOR" } }),
      },
    }),
  );

  try {
    const id = newRequestId();
    const req = request("PATCH", { role: "EDITOR", actorId: "spoofed" });
    setUpstreamRequestId(req.headers, id);
    const response = await updateUserRole(req, context(targetId));
    expect(response.status).toBe(200);
    expect(response.headers.get(requestIdHeader)).toBe(id);
    expect(await response.json()).toEqual({ id: targetId, roleName: "EDITOR" });
    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.parse(info.mock.calls[0][0])).toMatchObject({
      event: "user.role.changed",
      category: "audit",
      outcome: "success",
      level: "info",
      requestId: id,
      actorId,
      targetId,
      role: "EDITOR",
    });
    expect(JSON.stringify(info.mock.calls)).not.toMatch(
      /private@example|spoofed/,
    );
  } finally {
    info.mockRestore();
    vi.unstubAllEnvs();
  }
});

describe("public registration roles", () => {
  it.each(["ADMIN", "EDITOR", "AUTHOR"])(
    "forces SUBSCRIBER despite browser and administrative %s roles",
    async (elevated) => {
      prisma.siteSettings.findUnique.mockResolvedValue({
        defaultUserRole: elevated,
      });
      await getAuth();
      const options = configureAuth.mock.calls[0]?.[0];
      const before = options?.databaseHooks?.user?.create?.before;

      if (!before) {
        throw new Error("Missing registration authorization hook");
      }

      const result = await before(
        {
          id: "new",
          name: "New",
          email: "new@example.com",
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          role: elevated,
          roleId: "elevated-id",
        },
        null,
      );
      expect(result).toEqual({
        data: { email: "new@example.com", roleId: "subscriber-role" },
      });
      expect(options?.user?.additionalFields?.roleId).toMatchObject({
        input: false,
      });
      expect(prisma.role.findUniqueOrThrow).toHaveBeenCalledWith({
        where: { name: "SUBSCRIBER" },
        select: { id: true },
      });
      expect(prisma.siteSettings.findUnique).not.toHaveBeenCalled();
    },
  );

  it("fails closed if the public registration role is absent", async () => {
    prisma.role.findUniqueOrThrow.mockRejectedValue(new Error("Role missing"));
    await getAuth();
    const before =
      configureAuth.mock.calls[0]?.[0].databaseHooks?.user?.create?.before;

    if (!before) {
      throw new Error("Missing registration authorization hook");
    }

    await expect(
      before(
        {
          id: "new",
          name: "New",
          email: "new@example.com",
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        null,
      ),
    ).rejects.toThrow("Role missing");
  });

  it("assigns SUBSCRIBER to roleless sessions without overwriting a concurrent role change", async () => {
    role = "SUBSCRIBER";
    prisma.user.findUnique
      .mockResolvedValueOnce({ roleId: null })
      .mockResolvedValueOnce({ role: { name: "SUBSCRIBER" } });
    expect((await getSessionWithRole())?.user.role).toBe("SUBSCRIBER");
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "author-1", roleId: null },
      data: { roleId: "subscriber-role" },
    });
    expect(prisma.siteSettings.findUnique).not.toHaveBeenCalled();
  });
});

describe.each(routes)(
  "$type editor round trip",
  ({ type, create, update, read }) => {
    it("preserves create and edit content through the portable wire format, validator, service, repository and read route", async () => {
      role = "AUTHOR";
      const blocks = [
        {
          type: "heading" as const,
          level: 2 as const,
          children: [{ text: "Formatted", bold: true }],
        },
      ];
      const common = {
        status: "PUBLISHED" as const,
        slug: "round-trip",
        title: "Round trip",
        content: serializeRichContent(blocks),
        tags: [],
      };
      const dto =
        type === "PAGE"
          ? {
              ...common,
              type: "PAGE",
              layout: "CONTACT",
              parentId: null,
              inHeaderMenu: true,
              inFooterMenu: false,
            }
          : {
              ...common,
              type: "POST",
              excerpt: EMPTY_RICH_CONTENT,
              cover: null,
              gallery: [],
              publishedAt: "2024-02-01T12:00:00.000Z",
            };
      expect((await create(request("POST", dto), context(""))).status).toBe(
        201,
      );
      const created = await (await read(request(), context("created"))).json();
      expect(created.item.content).toEqual(blocks);

      if (type === "PAGE") {
        expect(created.item).toMatchObject({
          type: "CONTACT",
          inHeaderMenu: true,
        });
      } else {
        expect(created.item.publishedAt).toBe("2024-02-01T12:00:00.000Z");
      }

      const edited = [
        {
          type: "paragraph" as const,
          children: [{ text: "Edited", italic: true }],
        },
      ];
      const nextDto = {
        ...dto,
        expectedVersion: 0,
        content: serializeRichContent(edited),
        ...(type === "POST" ? { excerpt: serializeRichContent(blocks) } : {}),
      };
      expect(
        (await update(request("PUT", nextDto), context("created"))).status,
      ).toBe(200);
      const result = await (await read(request(), context("created"))).json();
      expect(result.item.content).toEqual(edited);

      if (type === "POST") {
        expect(result.item.excerpt).toEqual(blocks);
      }
    });

    it.each([
      "",
      "Legacy literal <script>text</script>",
      '[{"type":"paragraph","children":[{"text":"Legacy Slate"}]}]',
      EMPTY_RICH_CONTENT,
    ])(
      "reads and version-saves legacy content without composition or revisions: %s",
      async (content) => {
        role = "ADMIN";
        const record = records.find(
          (item) => item.id === (type === "PAGE" ? "page-draft" : "post-draft"),
        );

        if (!record) {
          throw new Error("Missing legacy fixture");
        }

        record.content = content;
        const response = await read(request(), context(record.id));
        expect(response.status).toBe(200);
        const before = await response.json();
        expect(before.item.workingVersion).toBe(0);
        expect(before.item.content.length).toBeGreaterThan(0);
        expect(
          (
            await update(
              request("PUT", { expectedVersion: 0, title: "Legacy saved" }),
              context(record.id),
            )
          ).status,
        ).toBe(200);
        const after = await (await read(request(), context(record.id))).json();
        expect(after.item).toMatchObject({
          title: "Legacy saved",
          workingVersion: 1,
          content: before.item.content,
        });
      },
    );

    it("returns a stable failure for corrupt stored documents without changing them", async () => {
      role = "AUTHOR";
      const record = records.find(
        (item) => item.id === (type === "PAGE" ? "page-draft" : "post-draft"),
      );

      if (!record) {
        throw new Error("Expected fixture content");
      }

      record.content = '{"version":99,"secret":"private-data"}';
      const response = await read(request(), context(record.id));
      expect(response.status).toBe(500);
      expect(JSON.stringify(await response.json())).not.toContain(
        "private-data",
      );
      expect(prisma.page.update).not.toHaveBeenCalled();
    });

    it.each(["<script>alert(1)</script>", "[]", '{"version":2,"blocks":[]}'])(
      "rejects invalid rich content before persistence",
      async (content) => {
        role = "AUTHOR";
        expect(
          (
            await create(
              request("POST", {
                type,
                status: "DRAFT",
                slug: "invalid",
                title: "Invalid",
                content,
              }),
              context(""),
            )
          ).status,
        ).toBe(400);
        expect(prisma.page.create).not.toHaveBeenCalled();
        expect(
          (
            await update(
              request("PUT", { expectedVersion: 0, content }),
              context(type === "PAGE" ? "page-draft" : "post-draft"),
            )
          ).status,
        ).toBe(400);
        expect(prisma.page.update).not.toHaveBeenCalled();
      },
    );
  },
);
