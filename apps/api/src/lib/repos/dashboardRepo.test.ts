import { beforeEach, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    page: {
      groupBy: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    media: {
      count: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));
vi.mock("@nextpress/db/src/client", () => ({ prisma }));

import { getDashboardSummary } from "./dashboardRepo";

beforeEach(() => {
  vi.resetAllMocks();
  prisma.page.groupBy.mockResolvedValue([]);
  prisma.page.count.mockResolvedValue(0);
  prisma.page.findMany.mockResolvedValue([]);
  prisma.media.count.mockResolvedValue(0);
  prisma.$transaction.mockImplementation((queries) => Promise.all(queries));
});

it("queries five recent and scheduled posts or pages in the requested order", async () => {
  const now = new Date("2026-11-23T12:00:00.000Z");
  const recent = Array.from({ length: 5 }, (_, index) => ({
    id: `recent-${index}`,
    type: index % 2 === 0 ? "POST" : "PAGE",
    title: `Recent ${index}`,
    updatedAt: new Date(now.getTime() - index * 1_000),
    publishedAt: null,
    status: "DRAFT",
    author: { name: "Author" },
  }));
  const scheduled = Array.from({ length: 5 }, (_, index) => ({
    id: `scheduled-${index}`,
    type: index % 2 === 0 ? "POST" : "PAGE",
    title: `Scheduled ${index}`,
    publishedAt: new Date(now.getTime() + (index + 1) * 1_000),
  }));
  prisma.page.findMany
    .mockResolvedValueOnce(recent)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(scheduled);

  const summary = await getDashboardSummary(
    { id: "author", role: "AUTHOR" },
    now,
  );

  const [recentQuery, draftQuery, scheduledQuery] =
    prisma.page.findMany.mock.calls;
  expect(recentQuery[0]).toMatchObject({
    take: 5,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });
  expect(draftQuery[0]).toMatchObject({
    take: 3,
    where: { status: "DRAFT" },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });
  expect(scheduledQuery[0]).toMatchObject({
    take: 5,
    where: { status: "PUBLISHED", publishedAt: { gt: now } },
    orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
  });
  expect(summary.recentContent.map(({ id }) => id)).toEqual(
    recent.map(({ id }) => id),
  );
  expect(summary.scheduledContent.map(({ id }) => id)).toEqual(
    scheduled.map(({ id }) => id),
  );
});

it("omits scheduled rows without a publication date and returns empty lists", async () => {
  prisma.page.findMany
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      {
        id: "invalid-schedule",
        type: "POST",
        title: "No date",
        publishedAt: null,
      },
    ]);

  const summary = await getDashboardSummary(
    { id: "admin", role: "ADMIN" },
    new Date("2026-11-23T12:00:00.000Z"),
  );

  expect(summary.recentContent).toEqual([]);
  expect(summary.scheduledContent).toEqual([]);
});

it("reports posts without a cover and images without alt text", async () => {
  prisma.page.count.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
  prisma.media.count.mockResolvedValueOnce(3);

  const summary = await getDashboardSummary({ id: "editor", role: "EDITOR" });

  expect(prisma.page.count.mock.calls[1][0]).toMatchObject({
    where: { type: "POST", coverId: null },
  });
  expect(prisma.media.count).toHaveBeenCalledWith({
    where: {
      mime: { startsWith: "image/" },
      OR: [{ alt: null }, { alt: "" }],
    },
  });
  expect(summary.contentHealth).toEqual({
    postsWithoutCover: 2,
    imagesWithoutAlt: 3,
  });
});
