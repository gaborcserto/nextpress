import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: { page: { groupBy: vi.fn() } },
}));

vi.mock("@nextpress/db/src/client", () => ({ prisma }));

import { authorContentStats } from "./author-stats";

const now = new Date("2026-06-01T12:00:00.000Z");

describe("authorContentStats", () => {
  beforeEach(() => {
    prisma.page.groupBy.mockReset();
  });

  it("counts published posts, published pages and draft posts per author in three grouped queries", async () => {
    prisma.page.groupBy
      .mockResolvedValueOnce([{ authorId: "ada", _count: { _all: 4 } }])
      .mockResolvedValueOnce([{ authorId: "ada", _count: { _all: 1 } }])
      .mockResolvedValueOnce([{ authorId: "ada", _count: { _all: 2 } }]);

    const stats = await authorContentStats(["ada", "grace"], null, now);

    expect(prisma.page.groupBy).toHaveBeenCalledTimes(3);
    expect(stats.get("ada")).toEqual({ posts: 4, pages: 1, drafts: 2 });
    expect(stats.get("grace")).toEqual({ posts: 0, pages: 0, drafts: 0 });
  });

  it("uses the same definitions as the lists it links to: published means status plus a past publish date, pages exclude the homepage", async () => {
    prisma.page.groupBy.mockResolvedValue([]);

    await authorContentStats(["ada"], null, now);

    const [posts, pages, drafts] = prisma.page.groupBy.mock.calls.map(
      (call) => call[0].where.AND[2],
    );
    expect(posts).toEqual({
      type: "POST",
      status: "PUBLISHED",
      publishedAt: { lte: now },
    });
    expect(pages).toMatchObject({
      type: "PAGE",
      status: "PUBLISHED",
      publishedAt: { lte: now },
      layout: { not: expect.any(String) },
    });
    expect(drafts).toEqual({ type: "POST", status: "DRAFT" });
  });

  it("restricts every count to the content the viewer may read", async () => {
    prisma.page.groupBy.mockResolvedValue([]);

    await authorContentStats(
      ["ada"],
      { id: "subscriber", role: "SUBSCRIBER" },
      now,
    );

    for (const [call] of prisma.page.groupBy.mock.calls) {
      expect(call.where.AND[0]).toEqual({ authorId: { in: ["ada"] } });
      expect(call.where.AND[1]).toEqual(
        expect.objectContaining({ status: "PUBLISHED" }),
      );
    }
  });

  it("skips the database entirely when there are no authors", async () => {
    const stats = await authorContentStats([], null, now);

    expect(stats.size).toBe(0);
    expect(prisma.page.groupBy).not.toHaveBeenCalled();
  });
});
