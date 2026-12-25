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

const enabled = {
  siteName: "Daily News",
  siteDescription: "Independent reporting",
  discovery: { searchEngineIndexing: true, rssFeed: true, rssFooterLink: true },
};

beforeEach(() => {
  vi.stubEnv("SITE_URL", "https://news.example");
  fetchPublic.mockReset();
  getPublicSiteSettings.mockReset();
  getPublicSiteSettings.mockResolvedValue(enabled);
  fetchPublic.mockResolvedValue({
    contentMode: "summary",
    items: [
      {
        id: "post_1",
        slug: "harbour",
        title: "Harbour & Boats",
        summary: "Boats return.",
        readingMinutes: 2,
        editorialLabel: null,
        publishedAt: "2026-12-20T09:30:00.000Z",
        author: { name: "Reporter" },
        taxonomies: [{ type: "CATEGORY", slug: "news", name: "News" }],
        cover: null,
      },
    ],
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /rss.xml", () => {
  it("serves the published posts as RSS 2.0 with the RSS content type", async () => {
    const response = await GET(new Request("https://news.example/rss.xml"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/rss+xml; charset=utf-8",
    );
    expect(body).toContain("<title>Daily News</title>");
    expect(body).toContain("<title>Harbour &amp; Boats</title>");
    expect(body).toContain(
      '<guid isPermaLink="false">nextpress-post-post_1</guid>',
    );
    expect(body).toContain(
      "<link>https://news.example/en/posts/harbour</link>",
    );
    expect(fetchPublic).toHaveBeenCalledWith("feed", expect.anything(), true);
  });

  it("is unavailable, and does not read the feed, when RSS is disabled", async () => {
    getPublicSiteSettings.mockResolvedValue({
      ...enabled,
      discovery: {
        searchEngineIndexing: true,
        rssFeed: false,
        rssFooterLink: false,
      },
    });

    const response = await GET(new Request("https://news.example/rss.xml"));

    expect(response.status).toBe(404);
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it("is unavailable when the API reports the feed as disabled", async () => {
    fetchPublic.mockResolvedValue(null);

    const response = await GET(new Request("https://news.example/rss.xml"));

    expect(response.status).toBe(404);
  });

  it("returns 503 instead of an empty feed when the public API fails", async () => {
    fetchPublic.mockRejectedValue(new PublicApiError(503, "transport"));

    const response = await GET(new Request("https://news.example/rss.xml"));

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("<rss");
  });
});
