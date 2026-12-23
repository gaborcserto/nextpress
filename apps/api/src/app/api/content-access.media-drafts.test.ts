// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { PUT as updateSettings } from "@/app/api/admin/settings/route";
import { DELETE as deleteAdminTag } from "@/app/api/admin/tags/[id]/route";
import { PATCH as updateUserRole } from "@/app/api/admin/users/[id]/role/route";
import { DELETE as deleteUser } from "@/app/api/admin/users/[id]/route";
import { POST as createUser } from "@/app/api/admin/users/create/route";
import { PATCH as patchMediaMetadata } from "@/app/api/media/[id]/metadata/route";
import { GET as browseMedia } from "@/app/api/media/library/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import {
  PUT as updatePage,
  DELETE as deletePage,
} from "@/app/api/pages/[id]/route";
import { POST as createPage } from "@/app/api/pages/route";
import {
  PUT as updatePost,
  DELETE as deletePost,
} from "@/app/api/post/[id]/route";
import { POST as createPost } from "@/app/api/post/route";
import {
  GET as loadPrivateDraft,
  PUT as savePrivateDraft,
} from "@/app/api/private-drafts/[id]/route";
import { PUT as replaceTags } from "@/app/api/tags/link/route";
import { POST as createTag, DELETE as deleteTag } from "@/app/api/tags/route";
import {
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

describe("media management authorization", () => {
  it.each([
    { viewer: null, status: 401 },
    { viewer: "SUBSCRIBER" as const, status: 403 },
  ])(
    "denies browsing, upload and metadata changes with status $status",
    async ({ viewer, status }) => {
      state.role = viewer;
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
    state.role = "AUTHOR";
    const response = await browseMedia(
      request("GET", undefined, "?page=1&page=2"),
      context(""),
    );

    expect(response.status).toBe(400);
  });
});

describe("private draft admission through real auth middleware", () => {
  it.each([null, "SUBSCRIBER"] as const)(
    "rejects private reads and writes for %s",
    async (viewer) => {
      state.role = viewer;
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
    state.role = "ADMIN";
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
      state.role = "ADMIN";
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
    state.role = "ADMIN";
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
