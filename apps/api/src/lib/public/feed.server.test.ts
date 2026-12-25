import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, readStoredDiscoverySettings } = vi.hoisted(() => ({
  findMany: vi.fn(),
  readStoredDiscoverySettings: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@nextpress/db", () => ({ prisma: { page: { findMany } } }));
vi.mock("../settings/discovery-settings.server", () => ({
  readStoredDiscoverySettings,
}));

import { getPublishedFeed } from "./feed.server";

const now = new Date("2026-12-25T12:00:00.000Z");
const row = {
  slug: "harbour",
  title: "Harbour",
  excerpt: "{}",
  readingMinutes: 2,
  editorialLabel: null,
  publishedAt: new Date("2026-12-20T09:30:00.000Z"),
  author: { name: "Reporter" },
  taxonomies: [],
  cover: null,
};

beforeEach(() => {
  findMany.mockReset();
  readStoredDiscoverySettings.mockReset();
});

describe("getPublishedFeed", () => {
  it("is absent, and reads no posts, while the feed is disabled", async () => {
    readStoredDiscoverySettings.mockResolvedValue({
      rssEnabled: false,
      rssPostLimit: 20,
      rssContentMode: "summary",
      rssFooterIcon: false,
      searchEngineIndexing: true,
    });

    expect(await getPublishedFeed(now)).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("selects only published posts, newest first, up to the stored limit, without article bodies in summary mode", async () => {
    readStoredDiscoverySettings.mockResolvedValue({
      rssEnabled: true,
      rssPostLimit: 5,
      rssContentMode: "summary",
      rssFooterIcon: false,
      searchEngineIndexing: true,
    });
    findMany.mockResolvedValue([row]);

    const feed = await getPublishedFeed(now);
    const query = findMany.mock.calls[0]?.[0];

    expect(query.where).toEqual({
      type: "POST",
      status: "PUBLISHED",
      publishedAt: { not: null, lte: now },
    });
    expect(query.orderBy).toEqual([{ publishedAt: "desc" }, { slug: "asc" }]);
    expect(query.take).toBe(5);
    expect(query.select).not.toHaveProperty("content");
    expect(feed?.contentMode).toBe("summary");
    expect(feed?.items[0]).not.toHaveProperty("content");
  });

  it("includes the parsed article body only in full-content mode", async () => {
    readStoredDiscoverySettings.mockResolvedValue({
      rssEnabled: true,
      rssPostLimit: 20,
      rssContentMode: "full",
      rssFooterIcon: false,
      searchEngineIndexing: true,
    });
    findMany.mockResolvedValue([
      {
        ...row,
        content: JSON.stringify({
          version: 1,
          blocks: [{ type: "paragraph", children: [{ text: "Body" }] }],
        }),
      },
    ]);

    const feed = await getPublishedFeed(now);

    expect(findMany.mock.calls[0]?.[0].select).toHaveProperty("content", true);
    expect(feed?.items[0]?.content).toEqual({
      version: 1,
      blocks: [{ type: "paragraph", children: [{ text: "Body" }] }],
    });
  });

  it("falls back to an empty body rather than failing the feed on corrupt stored content", async () => {
    readStoredDiscoverySettings.mockResolvedValue({
      rssEnabled: true,
      rssPostLimit: 20,
      rssContentMode: "full",
      rssFooterIcon: false,
      searchEngineIndexing: true,
    });
    findMany.mockResolvedValue([{ ...row, content: "{not json" }]);

    const feed = await getPublishedFeed(now);

    expect(feed?.items[0]?.content).toEqual({
      version: 1,
      blocks: [expect.any(Object)],
    });
  });
});
