import { describe, expect, it } from "vitest";

import { robotsTxt } from "./robots";

describe("robotsTxt", () => {
  it("names the absolute sitemap and keeps only live preview out of crawling", () => {
    expect(robotsTxt("https://news.example/sitemap.xml")).toBe(
      "User-agent: *\nDisallow: /live-preview\n\nSitemap: https://news.example/sitemap.xml\n",
    );
  });

  it("never disallows public pages, so noindex on previously indexed pages stays discoverable", () => {
    expect(robotsTxt(null)).toBe("User-agent: *\nDisallow: /live-preview\n");
    expect(robotsTxt(null)).not.toMatch(/Disallow: \/\n/);
    expect(robotsTxt(null)).not.toContain("Disallow: /search");
  });
});
