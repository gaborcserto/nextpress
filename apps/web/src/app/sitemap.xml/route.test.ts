// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchPublic, getPublicSiteSettings } = vi.hoisted(() => ({
  fetchPublic: vi.fn(),
  getPublicSiteSettings: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/content/public-api.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/content/public-api.server")>()),
  fetchPublic,
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings,
}));

import { PublicApiError } from "@/lib/content/public-api.server";

import { GET } from "./route";

const indexable = {
  discovery: {
    searchEngineIndexing: true,
    rssFeed: true,
    rssFooterLink: false,
  },
};

beforeEach(() => {
  vi.stubEnv("SITE_URL", "https://news.example");
  vi.stubEnv("NEXTPRESS_SEARCH_INDEXING", "");
  fetchPublic.mockReset();
  getPublicSiteSettings.mockReset();
  fetchPublic.mockImplementation(async (path: string) => {
    if (path.startsWith("content?")) {
      return {
        items: [
          {
            type: "POST",
            slug: "harbour",
            title: "Harbour",
            updatedAt: "2026-12-19T10:00:00.000Z",
          },
        ],
        hasMore: false,
      };
    }

    if (path.startsWith("categories?")) {
      return { categories: [], hasMore: false, total: 0 };
    }

    return { tags: [], hasMore: false, total: 0 };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /sitemap.xml", () => {
  it("serves the canonical URL list as UTF-8 XML", async () => {
    getPublicSiteSettings.mockResolvedValue(indexable);

    const response = await GET(new Request("https://news.example/sitemap.xml"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/xml; charset=utf-8",
    );
    expect(body).toContain("<loc>https://news.example/en/posts/harbour</loc>");
    expect(body).toContain("<lastmod>2026-12-19T10:00:00.000Z</lastmod>");
  });

  it("answers 304 when the client already holds the current document", async () => {
    getPublicSiteSettings.mockResolvedValue(indexable);
    const first = await GET(new Request("https://news.example/sitemap.xml"));
    const etag = first.headers.get("ETag");

    const second = await GET(
      new Request("https://news.example/sitemap.xml", {
        headers: { "If-None-Match": etag ?? "" },
      }),
    );

    expect(second.status).toBe(304);
  });

  it("is not offered while indexing is disabled by the editable setting", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: false,
        rssFeed: true,
        rssFooterLink: false,
      },
    });

    const response = await GET(new Request("https://news.example/sitemap.xml"));

    expect(response.status).toBe(404);
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it("is not offered and does not read the API when the deployment restricts indexing", async () => {
    vi.stubEnv("NEXTPRESS_SEARCH_INDEXING", "disabled");

    const response = await GET(new Request("https://news.example/sitemap.xml"));

    expect(response.status).toBe(404);
    expect(getPublicSiteSettings).not.toHaveBeenCalled();
  });

  it("returns 503 instead of an empty sitemap when the public API fails", async () => {
    getPublicSiteSettings.mockResolvedValue(indexable);
    fetchPublic.mockRejectedValue(new PublicApiError(503, "transport"));

    const response = await GET(new Request("https://news.example/sitemap.xml"));

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("<urlset");
  });
});
