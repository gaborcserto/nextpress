// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchPublic } = vi.hoisted(() => ({ fetchPublic: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/content/public-api.server", () => ({ fetchPublic }));

import { collectSitemapEntries } from "./sitemap-source.server";

const origin = new URL("https://news.example");

function contentPage(items: unknown[], hasMore = false) {
  return { items, hasMore };
}

beforeEach(() => {
  fetchPublic.mockReset();
});

describe("collectSitemapEntries", () => {
  it("lists the homepage, archives, posts and pages at their canonical addresses", async () => {
    fetchPublic.mockImplementation(async (path: string) => {
      if (path.startsWith("content?")) {
        return contentPage([
          {
            type: "PAGE",
            canonicalPath: "/",
            slug: "home",
            title: "Home",
            updatedAt: "2026-12-20T09:00:00.000Z",
          },
          {
            type: "POST",
            slug: "harbour",
            title: "Harbour",
            updatedAt: "2026-12-19T10:00:00.000Z",
          },
          {
            type: "PAGE",
            canonicalPath: "/pages/about",
            slug: "about",
            title: "About",
            updatedAt: "2026-12-01T10:00:00.000Z",
          },
        ]);
      }

      if (path.startsWith("categories?")) {
        return {
          categories: [
            { type: "CATEGORY", slug: "news", name: "News", postCount: 2 },
          ],
          hasMore: false,
          total: 1,
        };
      }

      return {
        tags: [{ type: "TAG", slug: "boats", name: "Boats", postCount: 1 }],
        hasMore: false,
        total: 1,
      };
    });

    const entries = await collectSitemapEntries(origin);

    expect(entries).toEqual([
      {
        url: "https://news.example/en/",
        lastModified: "2026-12-20T09:00:00.000Z",
      },
      { url: "https://news.example/en/posts" },
      { url: "https://news.example/en/tags" },
      {
        url: "https://news.example/en/posts/harbour",
        lastModified: "2026-12-19T10:00:00.000Z",
      },
      {
        url: "https://news.example/en/pages/about",
        lastModified: "2026-12-01T10:00:00.000Z",
      },
      { url: "https://news.example/en/categories/news" },
      { url: "https://news.example/en/tags/boats" },
    ]);
  });

  it("lists the homepage without a lastmod when the content index does not report it", async () => {
    fetchPublic.mockImplementation(async (path: string) => {
      if (path.startsWith("content?")) {
        return contentPage([]);
      }

      if (path.startsWith("categories?")) {
        return { categories: [], hasMore: false, total: 0 };
      }

      return { tags: [], hasMore: false, total: 0 };
    });

    const [home] = await collectSitemapEntries(origin);

    expect(home).toEqual({ url: "https://news.example/en/" });
  });

  it("pages through the content index and keeps every published item", async () => {
    fetchPublic.mockImplementation(async (path: string) => {
      if (path === "content?limit=100&offset=0") {
        return contentPage(
          Array.from({ length: 100 }, (_, index) => ({
            type: "POST",
            slug: `story-${index}`,
            title: "Story",
            updatedAt: "2026-12-01T00:00:00.000Z",
          })),
          true,
        );
      }

      if (path === "content?limit=100&offset=100") {
        return contentPage([
          {
            type: "POST",
            slug: "last",
            title: "Last",
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        ]);
      }

      if (path.startsWith("categories?")) {
        return { categories: [], hasMore: false, total: 0 };
      }

      return { tags: [], hasMore: false, total: 0 };
    });

    const entries = await collectSitemapEntries(origin);

    expect(
      entries.filter((entry) => entry.url.includes("/posts/")).length,
    ).toBe(101);
    expect(entries.at(-1)?.url).toBe("https://news.example/en/posts/last");
  });

  it("fails rather than publishing a partial sitemap when the content index exceeds its window", async () => {
    fetchPublic.mockImplementation(async () => contentPage([], true));

    await expect(collectSitemapEntries(origin)).rejects.toThrow(
      "Sitemap exceeds the supported content index window",
    );
  });

  it("lists no archive when the directories report no published items", async () => {
    fetchPublic.mockImplementation(async (path: string) => {
      if (path.startsWith("content?")) {
        return contentPage([]);
      }

      if (path.startsWith("categories?")) {
        return { categories: [], hasMore: false, total: 0 };
      }

      return { tags: [], hasMore: false, total: 0 };
    });

    const urls = (await collectSitemapEntries(origin)).map(({ url }) => url);

    expect(
      urls.some(
        (url) => url.includes("/categories/") || url.includes("/tags/"),
      ),
    ).toBe(false);
  });
});
