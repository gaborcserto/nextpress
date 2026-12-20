import { serializeRichContent } from "@nextpress/shared/content";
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

import {
  getPublicPageNavigation,
  getPublishedPage,
  getPublishedHome,
  getPublishedPost,
  getPublishedPosts,
} from "./content.server";

const row = {
  slug: "published",
  title: "Published",
  excerpt: "Legacy summary",
  readingMinutes: 1,
  content: serializeRichContent([
    { type: "paragraph", children: [{ text: "Body", bold: true }] },
  ]),
  publishedAt: new Date("2024-01-01T00:00:00Z"),
  author: {
    name: "Author",
    email: "private@example.test",
    role: "ADMIN",
    id: "private-id",
  },
  taxonomies: [
    { taxonomy: { type: "TAG", name: "News", slug: "news", id: "private-id" } },
  ],
  cover: {
    url: "/uploads/cover.png",
    alt: "Cover",
    mime: "image/png",
    width: 800,
    height: 600,
    key: "private-key",
    uploadedById: "private-id",
  },
  id: "private-id",
  status: "PUBLISHED",
  parentId: "private-parent",
  layout: "REDIRECT",
  redirectTo: "https://example.test",
  viewCount: 5,
  revisions: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  findFirst.mockResolvedValue(row);
  findMany.mockResolvedValue([]);
  count.mockResolvedValue(0);
  findMedia.mockResolvedValue([]);
});

describe("public published content boundary", () => {
  it("projects only current variants for images referenced in published rich content", async () => {
    findFirst.mockResolvedValue({
      ...row,
      content: serializeRichContent([
        {
          type: "image",
          mediaId: "lake",
          alt: "Lake",
          children: [{ text: "" }],
        },
      ]),
    });
    findMedia.mockResolvedValue([
      {
        id: "lake",
        mime: "image/jpeg",
        key: "current",
        width: 2400,
        height: 1800,
        variants: [
          {
            variant: "medium",
            version: 1,
            sourceKey: "current",
            width: 640,
            height: 480,
            mime: "image/webp",
            size: 100,
          },
          {
            variant: "small",
            version: 1,
            sourceKey: "stale",
            width: 320,
            height: 240,
            mime: "image/webp",
            size: 50,
          },
        ],
      },
    ]);

    const result = await getPublishedPost("published");

    expect(findMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ["lake"] } }),
      }),
    );
    expect(result?.contentMedia).toEqual([
      {
        id: "lake",
        width: 2400,
        height: 1800,
        variants: [
          {
            id: "medium",
            version: 1,
            width: 640,
            height: 480,
            mime: "image/webp",
            size: 100,
            url: "/media/lake/variants/medium",
          },
        ],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("current");
  });
  it("resolves only a published Homepage at the public root", async () => {
    findFirst.mockResolvedValueOnce(row);

    expect(await getPublishedHome()).toMatchObject({ slug: "published" });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        type: "PAGE",
        layout: "HOME",
        status: "PUBLISHED",
        publishedAt: { not: null, lte: expect.any(Date) },
      },
      select: expect.objectContaining({ content: true }),
    });

    findFirst.mockResolvedValueOnce(null);
    expect(await getPublishedHome()).toBeNull();
  });

  it("reads only explicitly published pages whose publication time has arrived", async () => {
    findMany.mockResolvedValue([
      { id: row.id, slug: row.slug, parentId: null, layout: "STANDARD" },
    ]);
    expect(await getPublishedPage("published")).toMatchObject({
      slug: "published",
      publishedAt: row.publishedAt.toISOString(),
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        slug: "published",
        type: "PAGE",
        status: "PUBLISHED",
        publishedAt: { not: null, lte: expect.any(Date) },
      },
      select: expect.objectContaining({ content: true }),
    });
    const records: {
      slug: string;
      type: string;
      status: string;
      publishedAt: Date | null;
    }[] = [
      {
        slug: "draft",
        type: "PAGE",
        status: "DRAFT",
        publishedAt: row.publishedAt,
      },
      {
        slug: "future",
        type: "PAGE",
        status: "PUBLISHED",
        publishedAt: new Date("2999-01-01"),
      },
      {
        slug: "null-date",
        type: "PAGE",
        status: "PUBLISHED",
        publishedAt: null,
      },
      {
        slug: "wrong-type",
        type: "POST",
        status: "PUBLISHED",
        publishedAt: row.publishedAt,
      },
    ];
    findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: {
          slug: string;
          type: string;
          status: string;
          publishedAt: { not: null; lte: Date };
        };
      }) =>
        records.find(
          (item) =>
            item.slug === where.slug &&
            item.type === where.type &&
            item.status === where.status &&
            item.publishedAt !== null &&
            item.publishedAt <= where.publishedAt.lte,
        ) ?? null,
    );

    for (const slug of [
      "missing",
      "draft",
      "future",
      "null-date",
      "wrong-type",
    ]) {
      expect(await getPublishedPage(slug)).toBeNull();
    }
  });

  it("returns selected header and footer pages in deterministic title order", async () => {
    findMany.mockImplementation(
      async (args: {
        where: {
          type: string;
          status: string;
          publishedAt: { not: null; lte: Date };
          OR: { inHeaderMenu?: boolean; inFooterMenu?: boolean }[];
        };
        orderBy: { title?: string; slug?: string }[];
        select: Record<string, unknown>;
      }) => {
        expect(args.where).toEqual({
          type: "PAGE",
          status: "PUBLISHED",
          publishedAt: { not: null, lte: expect.any(Date) },
          OR: [{ inHeaderMenu: true }, { inFooterMenu: true }],
        });
        expect(args.orderBy).toEqual([{ title: "asc" }, { slug: "asc" }]);
        expect(args.select).toEqual({
          slug: true,
          title: true,
          inHeaderMenu: true,
          inFooterMenu: true,
        });
        const eligible = [
          {
            slug: "z-contact",
            title: "Contact",
            inHeaderMenu: false,
            inFooterMenu: true,
            status: "PUBLISHED",
            publishedAt: new Date("2025-01-01"),
          },
          {
            slug: "about",
            title: "About",
            inHeaderMenu: true,
            inFooterMenu: true,
            status: "PUBLISHED",
            publishedAt: new Date("2025-01-01"),
          },
          {
            slug: "draft",
            title: "Draft",
            inHeaderMenu: true,
            inFooterMenu: true,
            status: "DRAFT",
            publishedAt: new Date("2025-01-01"),
          },
          {
            slug: "future",
            title: "Future",
            inHeaderMenu: true,
            inFooterMenu: false,
            status: "PUBLISHED",
            publishedAt: new Date("2999-01-01"),
          },
          {
            slug: "unlisted",
            title: "Unlisted",
            inHeaderMenu: false,
            inFooterMenu: false,
            status: "PUBLISHED",
            publishedAt: new Date("2025-01-01"),
          },
        ];

        return eligible
          .filter(
            (item) =>
              item.status === args.where.status &&
              item.publishedAt <= args.where.publishedAt.lte &&
              args.where.OR.some(
                (flag) =>
                  (flag.inHeaderMenu && item.inHeaderMenu) ||
                  (flag.inFooterMenu && item.inFooterMenu),
              ),
          )
          .sort(
            (left, right) =>
              left.title.localeCompare(right.title) ||
              left.slug.localeCompare(right.slug),
          )
          .map(({ slug, title, inHeaderMenu, inFooterMenu }) => ({
            slug,
            title,
            inHeaderMenu,
            inFooterMenu,
          }));
      },
    );
    expect(await getPublicPageNavigation()).toEqual({
      header: [{ slug: "about", title: "About" }],
      footer: [
        { slug: "about", title: "About" },
        { slug: "z-contact", title: "Contact" },
      ],
    });
  });

  it("reads only explicitly published posts whose publication time has arrived", async () => {
    expect(await getPublishedPost("published")).toMatchObject({
      slug: "published",
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        slug: "published",
        type: "POST",
        status: "PUBLISHED",
        publishedAt: { not: null, lte: expect.any(Date) },
      },
      select: expect.objectContaining({
        content: true,
        cover: expect.any(Object),
      }),
    });
    findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: {
          slug: string;
          type: string;
          status: string;
          publishedAt: { not: null; lte: Date };
        };
      }) => {
        const records: {
          slug: string;
          type: string;
          status: string;
          publishedAt: Date | null;
        }[] = [
          {
            slug: "draft",
            type: "POST",
            status: "DRAFT",
            publishedAt: row.publishedAt,
          },
          {
            slug: "future",
            type: "POST",
            status: "PUBLISHED",
            publishedAt: new Date("2999-01-01"),
          },
          {
            slug: "null-date",
            type: "POST",
            status: "PUBLISHED",
            publishedAt: null,
          },
          {
            slug: "wrong-type",
            type: "PAGE",
            status: "PUBLISHED",
            publishedAt: row.publishedAt,
          },
        ];

        return (
          records.find(
            (item) =>
              item.slug === where.slug &&
              item.type === where.type &&
              item.status === where.status &&
              item.publishedAt !== null &&
              item.publishedAt <= where.publishedAt.lte,
          ) ?? null
        );
      },
    );

    for (const slug of [
      "missing",
      "draft",
      "future",
      "null-date",
      "wrong-type",
    ]) {
      expect(await getPublishedPost(slug)).toBeNull();
    }
  });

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
      async (args: {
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
        expect(args.orderBy).toEqual([
          { publishedAt: "desc" },
          { slug: "asc" },
        ]);
        expect(args.skip).toBe(0);
        expect(args.take).toBe(2);
        // Summaries use the persisted reading time and never load article bodies.
        expect(args.select).toHaveProperty("readingMinutes", true);
        expect(args.select).not.toHaveProperty("content");
        expect(args.select).toHaveProperty("cover.select.url", true);

        return [published, publishedNext, future, draft]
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
      },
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

  it.each(["UPPER", "bad/slug", "%2f", " padded "])(
    "does not query invalid slug %s",
    async (slug) => {
      expect(await getPublishedPage(slug)).toBeNull();
      expect(findFirst).not.toHaveBeenCalled();
    },
  );

  it.each([
    "javascript:alert(1)",
    "//external.test/image",
    "https://external.test/image",
    "/\\external.test/image",
  ])("omits unsupported cover URL %s", async (url) => {
    findFirst.mockResolvedValue({ ...row, cover: { ...row.cover, url } });
    expect((await getPublishedPost("published"))?.cover).toBeNull();
  });

  it("keeps published records readable when body or summary content is corrupt", async () => {
    findFirst.mockResolvedValue({
      ...row,
      content: '{"version":2}',
      excerpt: "[",
    });
    findMany.mockResolvedValue([
      { id: row.id, slug: row.slug, parentId: null, layout: "STANDARD" },
    ]);

    expect(await getPublishedPage("published")).toMatchObject({
      slug: "published",
      summary: "",
      content: {
        version: 1,
        blocks: [{ type: "paragraph", children: [{ text: "" }] }],
      },
    });
  });

  it("propagates database failures without treating them as missing content", async () => {
    findFirst.mockRejectedValue(new Error("Database unavailable"));
    await expect(getPublishedPage("published")).rejects.toThrow(
      "Database unavailable",
    );
  });
});

it.each([
  null,
  { url: "https://private.test/image", mime: "image/png" },
  { url: "//evil.test/image", mime: "image/png" },
])("omits missing or unsafe summary covers %j", async (cover) => {
  findMany.mockResolvedValue([{ ...row, cover }]);
  const batch = await getPublishedPosts();
  expect(batch.posts[0]?.cover).toBeNull();
  expect(JSON.stringify(batch)).not.toContain("private-key");
});
