/**
 * robots.txt never blocks public pages. A crawler must be able to fetch a previously indexed page to see
 * its noindex directive, so indexing is withdrawn by the page signals and the sitemap is simply omitted.
 * Live preview is not public content, so it is kept out of crawling. This file is not an access control.
 */
export function robotsTxt(sitemapUrl: string | null): string {
  const lines = ["User-agent: *", "Disallow: /live-preview"];

  if (sitemapUrl) {
    lines.push("", `Sitemap: ${sitemapUrl}`);
  }

  return `${lines.join("\n")}\n`;
}
