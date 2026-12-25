// @vitest-environment node
import { describe, expect, it } from "vitest";

import { sitemapXml } from "./sitemap";

describe("sitemapXml", () => {
  it("emits a sitemap-protocol document with the namespace and UTF-8 declaration", () => {
    const xml = sitemapXml([{ url: "https://news.example/en/" }]);

    expect(
      xml.startsWith(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ),
    ).toBe(true);
    expect(xml).toContain("<loc>https://news.example/en/</loc>");
    expect(xml.trimEnd().endsWith("</urlset>")).toBe(true);
  });

  it("includes lastmod only where the publication record provides one", () => {
    const xml = sitemapXml([
      {
        url: "https://news.example/en/posts/a",
        lastModified: "2026-12-20T09:30:00.000Z",
      },
      { url: "https://news.example/en/tags/news" },
    ]);

    expect(xml).toContain("<lastmod>2026-12-20T09:30:00.000Z</lastmod>");
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
  });

  it("escapes ampersands and quotes in URLs", () => {
    const xml = sitemapXml([
      { url: 'https://news.example/en/pages/a?x=1&y="2"' },
    ]);

    expect(xml).toContain(
      "<loc>https://news.example/en/pages/a?x=1&amp;y=&quot;2&quot;</loc>",
    );
  });

  it("is still a valid empty urlset when no URL is listed", () => {
    expect(sitemapXml([])).toContain("<urlset");
    expect(sitemapXml([])).not.toContain("<url>");
  });
});
