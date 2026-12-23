import { beforeEach, describe, expect, it, vi } from "vitest";

const { count, findFirst, findMany, findMedia } = vi.hoisted(() => ({
  count: vi.fn(),
  findFirst: vi.fn(),
  findMedia: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@nextpress/db", () => ({
  prisma: {
    page: { count, findFirst, findMany },
    media: { findMany: findMedia },
    $transaction: (
      transaction: (tx: {
        page: { findFirst: typeof findFirst; findMany: typeof findMany };
      }) => unknown,
    ) => transaction({ page: { findFirst, findMany } }),
  },
}));

import { row } from "./public-content-row.fixtures";
import { getPublishedPosts } from "./public-listings.server";

type ListedPost = typeof row & { publishedAt: Date | null; excerpt?: string };

/** A Prisma stand-in for the visible-post query: applies the where clause, ordering and paging it asks for. */
function visiblePostsQuery(records: ListedPost[]) {
  return async (args: {
    where: {
      type: string;
      status: string;
      publishedAt: { not: null; lte: Date };
    };
    orderBy: ({ publishedAt: string } | { slug: string })[];
    skip: number;
    take: number;
    select: Record<string, unknown>;
  }) => {
    expect(args.where).toEqual({
      type: "POST",
      status: "PUBLISHED",
      publishedAt: { not: null, lte: expect.any(Date) },
    });
    expect(args.orderBy).toEqual([{ publishedAt: "desc" }, { slug: "asc" }]);
    expect(args.skip).toBe(0);
    expect(args.take).toBe(2);
    // Summaries use the persisted reading time and never load article bodies.
    expect(args.select).toHaveProperty("readingMinutes", true);
    expect(args.select).not.toHaveProperty("content");
    expect(args.select).toHaveProperty("cover.select.url", true);

    return records
      .filter(
        (item) =>
          item.status === args.where.status &&
          item.publishedAt !== null &&
          item.publishedAt <= args.where.publishedAt.lte,
      )
      .sort(
        (left, right) =>
          right.publishedAt!.getTime() - left.publishedAt!.getTime() ||
          left.slug.localeCompare(right.slug),
      )
      .slice(args.skip, args.skip + args.take)
      .map(
        ({
          slug,
          title,
          excerpt,
          readingMinutes,
          publishedAt,
          author,
          taxonomies,
          cover,
        }) => ({
          cover,
          slug,
          title,
          excerpt,
          readingMinutes,
          publishedAt,
          author,
          taxonomies,
        }),
      );
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  findMany.mockResolvedValue([]);
  count.mockResolvedValue(0);
});

describe("public post listings", () => {
  it("lists published summaries in stable order and reports whether another bounded batch exists", async () => {
    const now = new Date();
    const published = {
      ...row,
      cover: {
        ...row.cover,
        id: "cover-id",
        variants: [
          {
            variant: "small",
            version: 1,
            sourceKey: row.cover.key,
            width: 320,
            height: 240,
            mime: "image/webp",
            size: 1234,
          },
        ],
      },
      excerpt: "A short summary",
      publishedAt: new Date(now.getTime() - 1000),
    };
    const publishedNext = {
      ...row,
      slug: "second",
      publishedAt: new Date(now.getTime() - 2000),
    };
    const future = {
      ...row,
      slug: "future",
      publishedAt: new Date(now.getTime() + 60_000),
    };
    const draft = { ...row, slug: "draft", status: "DRAFT" };
    // Two visible posts; the future and draft records are excluded by the shared where clause.
    count.mockResolvedValue(2);
    findMany.mockImplementation(
      visiblePostsQuery([published, publishedNext, future, draft]),
    );

    expect(await getPublishedPosts({ limit: 1 })).toEqual({
      posts: [
        {
          cover: {
            url: row.cover.url,
            alt: row.cover.alt,
            width: row.cover.width,
            height: row.cover.height,
            variants: [
              {
                id: "small",
                version: 1,
                width: 320,
                height: 240,
                mime: "image/webp",
                size: 1234,
                url: "/media/cover-id/variants/small",
              },
            ],
          },
          slug: "published",
          title: "Published",
          summary: "A short summary",
          readingMinutes: 1,
          publishedAt: published.publishedAt.toISOString(),
          author: { name: "Author" },
          taxonomies: [{ type: "TAG", name: "News", slug: "news" }],
        },
      ],
      hasMore: true,
      total: 2,
    });
  });

  it("caps batch size and offset and restores defaults for non-finite values", async () => {
    await getPublishedPosts({ limit: 500, offset: 1_000_000 });
    expect(findMany.mock.lastCall?.[0]).toMatchObject({
      take: 51,
      skip: 100_000,
    });
    await getPublishedPosts({ limit: Number.NaN, offset: Number.NaN });
    expect(findMany.mock.lastCall?.[0]).toMatchObject({ take: 11, skip: 0 });
  });
});
