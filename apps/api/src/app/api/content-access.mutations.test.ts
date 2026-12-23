// @vitest-environment node
import {
  EMPTY_RICH_CONTENT,
  serializeRichContent,
} from "@nextpress/shared/content";
import {
  newRequestId,
  requestIdHeader,
  setUpstreamRequestId,
} from "@nextpress/shared/request-correlation";
import { describe, expect, it, vi } from "vitest";

import { DELETE as deleteAdminTag } from "@/app/api/admin/tags/[id]/route";
import { PATCH as updateUserRole } from "@/app/api/admin/users/[id]/role/route";
import { DELETE as deleteUser } from "@/app/api/admin/users/[id]/route";
import { POST as createUser } from "@/app/api/admin/users/create/route";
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
import { POST as createPost, GET as listPosts } from "@/app/api/post/route";
import { DELETE as deleteTag } from "@/app/api/tags/route";
import { getAuth, getSessionWithRole } from "@/lib/auth/auth-server";
import {
  configureAuth,
  context,
  prisma,
  registerContentAccessHarness,
  request,
  session,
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

describe("authorized mutation abuse limits", () => {
  it.each(["ADMIN", "EDITOR", "AUTHOR"] as const)(
    "bounds %s content creation across page and post routes before persistence",
    async (viewer) => {
      state.role = viewer;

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
    state.role = "ADMIN";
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
    state.role = "ADMIN";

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
  state.role = "ADMIN";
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
    state.role = "SUBSCRIBER";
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
      state.role = "AUTHOR";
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
        state.role = "ADMIN";
        const record = state.records.find(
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
      state.role = "AUTHOR";
      const record = state.records.find(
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
        state.role = "AUTHOR";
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
