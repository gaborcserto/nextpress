// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getPublicSiteSettings } = vi.hoisted(() => ({
  getPublicSiteSettings: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings,
}));

import { GET } from "./route";

beforeEach(() => {
  vi.stubEnv("SITE_URL", "https://news.example");
  vi.stubEnv("NEXTPRESS_SEARCH_INDEXING", "");
  getPublicSiteSettings.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /robots.txt", () => {
  it("lists the absolute sitemap when indexing is permitted and enabled", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
    });

    const response = await GET(new Request("https://news.example/robots.txt"));
    const body = await response.text();

    expect(response.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(body).toContain("Sitemap: https://news.example/sitemap.xml");
  });

  it("omits the sitemap but keeps crawling open when the editable setting turns indexing off", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: false,
        rssFeed: true,
        rssFooterLink: false,
      },
    });

    const body = await (
      await GET(new Request("https://news.example/robots.txt"))
    ).text();

    expect(body).not.toContain("Sitemap:");
    expect(body).not.toContain("Disallow: /\n");
  });

  it("keeps crawling open without reading the API when the deployment restricts indexing", async () => {
    vi.stubEnv("NEXTPRESS_SEARCH_INDEXING", "disabled");

    const body = await (
      await GET(new Request("https://news.example/robots.txt"))
    ).text();

    expect(body).toBe("User-agent: *\nDisallow: /live-preview\n");
    expect(getPublicSiteSettings).not.toHaveBeenCalled();
  });

  it("returns 503 when the settings cannot be read, rather than guessing the policy", async () => {
    const { PublicApiError } = await import("@/lib/content/public-api.server");
    getPublicSiteSettings.mockRejectedValue(
      new PublicApiError(503, "transport"),
    );

    const response = await GET(new Request("https://news.example/robots.txt"));

    expect(response.status).toBe(503);
  });
});
