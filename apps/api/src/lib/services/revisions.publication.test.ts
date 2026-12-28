import { EMPTY_RICH_CONTENT } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { beforeEach, expect, it, vi } from "vitest";

import { ContentNotFoundError } from "@/lib/auth/content-access";

import { revisionAction, RevisionConflictError } from "./revisions.server";

const { tx } = vi.hoisted(() => ({
  tx: {
    $executeRaw: vi.fn(),
    page: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    pageRevision: { findFirst: vi.fn(), create: vi.fn() },
    taxonomy: { findMany: vi.fn() },
    pageOnTaxonomy: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@nextpress/db/src/client", () => ({
  prisma: { $transaction: async (run: (db: typeof tx) => unknown) => run(tx) },
}));
const actor = { id: "owner", role: "AUTHOR" as const };
const publishedAt = new Date("2099-01-01T00:00:00Z");
const input = {
  expectedVersion: 4,
  revisionId: "revision",
  action: "publish" as const,
};

beforeEach(() => {
  vi.resetAllMocks();
  tx.page.findFirst.mockResolvedValue({
    status: "PUBLISHED",
    publishedAt,
    updatedAt: new Date("2026-01-01"),
  });
  tx.page.updateMany.mockResolvedValue({ count: 1 });
  tx.page.update.mockResolvedValue({ id: "page" });
  tx.pageRevision.findFirst.mockResolvedValue({
    id: "revision",
    title: "Revision",
    slug: "revision",
    content: EMPTY_RICH_CONTENT,
    excerpt: EMPTY_RICH_CONTENT,
    layout: "STANDARD",
    pageDocument: null,
  });
});

it("publishes a revision without prematurely exposing a scheduled item", async () => {
  await revisionAction("page", input, actor);
  expect(tx.page.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ status: "PUBLISHED", publishedAt }),
    }),
  );
  expect(tx.page.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: "page", authorId: "owner", workingVersion: 4 },
    }),
  );
});

it("does not publish on a stale revision token", async () => {
  tx.page.updateMany.mockResolvedValue({ count: 0 });
  await expect(revisionAction("page", input, actor)).rejects.toBeInstanceOf(
    RevisionConflictError,
  );
  expect(tx.page.update).not.toHaveBeenCalled();
});

it("does not access another author's revision", async () => {
  tx.page.findFirst.mockResolvedValue(null);
  await expect(revisionAction("page", input, actor)).rejects.toBeInstanceOf(
    ContentNotFoundError,
  );
  expect(tx.pageRevision.findFirst).not.toHaveBeenCalled();
});

it("rejects publishing a malformed historical snapshot before writes", async () => {
  tx.pageRevision.findFirst.mockResolvedValue({ title: "", slug: "valid" });
  await expect(revisionAction("page", input, actor)).rejects.toThrow();
  expect(tx.page.updateMany).not.toHaveBeenCalled();
  expect(tx.page.update).not.toHaveBeenCalled();
});

it("refuses to move the Homepage to draft through a revision action", async () => {
  tx.page.findFirst.mockResolvedValue({
    status: "PUBLISHED",
    publishedAt,
    updatedAt: new Date("2026-01-01"),
    layout: "HOME",
  });

  await expect(
    revisionAction("page", { ...input, action: "unpublish" }, actor),
  ).rejects.toMatchObject({ code: "PROTECTED_HOMEPAGE_STATUS" });
  expect(tx.page.update).not.toHaveBeenCalled();
});

it("refuses to publish a revision of another page type onto the Homepage", async () => {
  tx.page.findFirst.mockResolvedValue({
    status: "PUBLISHED",
    publishedAt,
    updatedAt: new Date("2026-01-01"),
    layout: "HOME",
  });

  await expect(revisionAction("page", input, actor)).rejects.toMatchObject({
    code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
  });
  expect(tx.page.update).not.toHaveBeenCalled();
});

it("publishes a Homepage revision with only the references that are still public", async () => {
  tx.page.findFirst.mockResolvedValue({
    status: "PUBLISHED",
    publishedAt,
    updatedAt: new Date("2026-01-01"),
    layout: "HOME",
  });
  tx.pageRevision.findFirst.mockResolvedValue({
    id: "revision",
    title: "Home",
    slug: "home",
    content: EMPTY_RICH_CONTENT,
    excerpt: EMPTY_RICH_CONTENT,
    layout: "HOME",
    pageDocument: null,
    homepageComposition: {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        mode: "manual",
        contentIds: ["published-story", "unpublished-story"],
      },
    },
  });
  tx.page.findMany.mockResolvedValue([{ id: "published-story" }]);

  await expect(revisionAction("page", input, actor)).resolves.toMatchObject({
    homepagePublication: { removedReferences: 1, baseFellBack: false },
  });

  expect(tx.page.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        homepageComposition: expect.objectContaining({
          carousel: expect.objectContaining({
            contentIds: ["published-story"],
          }),
        }),
      }),
    }),
  );
});

it.each(["publish", "restore", "unpublish"] as const)(
  "refuses a %s of a Homepage revision onto an ordinary page",
  async (action) => {
    tx.pageRevision.findFirst.mockResolvedValue({
      id: "revision",
      title: "Home",
      slug: "home",
      content: EMPTY_RICH_CONTENT,
      excerpt: EMPTY_RICH_CONTENT,
      layout: "HOME",
      pageDocument: null,
    });

    await expect(
      revisionAction("page", { ...input, action }, actor),
    ).rejects.toMatchObject({ code: "PROTECTED_SYSTEM_PAGE_IDENTITY" });
    expect(tx.page.update).not.toHaveBeenCalled();
    expect(tx.pageRevision.create).not.toHaveBeenCalled();
  },
);

it("reports the Homepage base fallback when the selected base page is no longer public", async () => {
  tx.page.findFirst
    .mockResolvedValueOnce({
      status: "PUBLISHED",
      publishedAt,
      updatedAt: new Date("2026-01-01"),
      layout: "HOME",
    })
    .mockResolvedValueOnce(null);
  tx.pageRevision.findFirst.mockResolvedValue({
    id: "revision",
    title: "Home",
    slug: "home",
    content: EMPTY_RICH_CONTENT,
    excerpt: EMPTY_RICH_CONTENT,
    layout: "HOME",
    pageDocument: null,
    homepageComposition: {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      base: {
        ...DEFAULT_HOMEPAGE_SETTINGS.base,
        mode: "page",
        pageId: "unpublished-base",
      },
    },
  });

  await expect(revisionAction("page", input, actor)).resolves.toMatchObject({
    homepagePublication: { removedReferences: 0, baseFellBack: true },
  });
  expect(tx.page.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        homepageComposition: expect.objectContaining({
          base: expect.objectContaining({ mode: "latest" }),
        }),
      }),
    }),
  );
});

it("reports no Homepage notice when an ordinary page revision is published", async () => {
  await expect(revisionAction("page", input, actor)).resolves.toMatchObject({
    homepagePublication: null,
  });
});
