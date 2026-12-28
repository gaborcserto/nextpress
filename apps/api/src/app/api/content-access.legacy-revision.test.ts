// @vitest-environment node
import { requestIdHeader } from "@nextpress/shared/request-correlation";
import { describe, expect, it, vi } from "vitest";

import {
  PATCH as transitionRevision,
  POST as savePageRevision,
} from "@/app/api/pages/[id]/revisions/route";
import {
  context,
  prisma,
  registerContentAccessHarness,
  request,
  revisionActorId,
  revisionPageId,
  revisionSnapshot,
  savedRevisionId,
  session,
  sourceRevisionId,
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
      pageOnTaxonomy: { findMany: vi.fn().mockResolvedValue([]) },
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
      state.role = "EDITOR";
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
        const transitionBody = createsRevision
          ? persisted
          : { id: revisionPageId };
        // Only the transition route adds the Homepage publication notice, which is null for ordinary pages.
        expect(await response.json()).toEqual(
          action === "save"
            ? persisted
            : { ...transitionBody, homepagePublication: null },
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
    state.role = failure === "forbidden" ? "SUBSCRIBER" : "EDITOR";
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
