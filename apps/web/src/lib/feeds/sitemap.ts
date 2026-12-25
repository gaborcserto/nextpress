import { xmlText } from "./xml";

export type SitemapEntry = { url: string; lastModified?: string };

/** Sitemap protocol limit for one document. Larger sites would need a sitemap index. */
export const SITEMAP_URL_LIMIT = 50_000;

export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const urls = entries.map(({ url, lastModified }) => {
    const lastmod = lastModified
      ? `\n    <lastmod>${xmlText(lastModified)}</lastmod>`
      : "";

    return `  <url>\n    <loc>${xmlText(url)}</loc>${lastmod}\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
