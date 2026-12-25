import { xmlText } from "./xml";

export type FeedImage = {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
};

export type FeedItem = {
  title: string;
  /** Stable identifier that survives slug changes; never a URL, so it is not a permalink. */
  guid: string;
  link: string;
  publishedAt: string;
  summary: string;
  contentHtml: string | null;
  author: string | null;
  categories: readonly string[];
  image: FeedImage | null;
};

export type FeedChannel = {
  title: string;
  description: string;
  link: string;
  selfLink: string;
};

/** RSS 2.0 with the Dublin Core, Media RSS and Atom namespaces used for author, image and self link. */
export function rssXml(
  channel: FeedChannel,
  items: readonly FeedItem[],
): string {
  const lastBuildDate = items[0]
    ? `\n    <lastBuildDate>${rfc822(items[0].publishedAt)}</lastBuildDate>`
    : "";

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    "  <channel>",
    `    <title>${xmlText(channel.title)}</title>`,
    `    <link>${xmlText(channel.link)}</link>`,
    `    <description>${xmlText(channel.description)}</description>`,
    `    <atom:link href="${xmlText(channel.selfLink)}" rel="self" type="application/rss+xml"/>${lastBuildDate}`,
    ...items.map(itemXml),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

function itemXml(item: FeedItem): string {
  const lines = [
    "    <item>",
    `      <title>${xmlText(item.title)}</title>`,
    `      <link>${xmlText(item.link)}</link>`,
    `      <guid isPermaLink="false">${xmlText(item.guid)}</guid>`,
    `      <pubDate>${rfc822(item.publishedAt)}</pubDate>`,
  ];

  if (item.summary) {
    lines.push(`      <description>${xmlText(item.summary)}</description>`);
  }

  if (item.contentHtml !== null) {
    lines.push(
      `      <content:encoded>${xmlText(item.contentHtml)}</content:encoded>`,
    );
  }

  if (item.author) {
    lines.push(`      <dc:creator>${xmlText(item.author)}</dc:creator>`);
  }

  for (const category of item.categories) {
    lines.push(`      <category>${xmlText(category)}</category>`);
  }

  if (item.image) {
    lines.push(imageXml(item.image));
  }

  lines.push("    </item>");

  return lines.join("\n");
}

function imageXml(image: FeedImage): string {
  const dimensions = [
    image.width ? ` width="${image.width}"` : "",
    image.height ? ` height="${image.height}"` : "",
  ].join("");
  const description = image.alt
    ? `<media:description>${xmlText(image.alt)}</media:description>`
    : "";

  return `      <media:content url="${xmlText(image.url)}" medium="image"${dimensions}>${description}</media:content>`;
}

/** RFC 822 dates as RSS 2.0 requires; the value is the stored publication time, never the request time. */
function rfc822(isoDate: string): string {
  return new Date(isoDate).toUTCString();
}
