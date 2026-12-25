// @vitest-environment node
import { describe, expect, it } from "vitest";

import { rssXml, type FeedItem } from "./rss";
import { feedChannel, feedItem } from "./rss-feed";

import type { PublicFeedSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

type PublicFeedItem = z.infer<typeof PublicFeedSchema>["items"][number];

const origin = new URL("https://news.example");
const channel = {
  title: "Daily & Co <News>",
  description: 'Independent "reporting"',
  link: "https://news.example/en/",
  selfLink: "https://news.example/rss.xml",
};

function item(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    title: "Ünicode ✓ & <markup>",
    guid: "nextpress-post-post_1",
    link: "https://news.example/en/posts/unicode",
    publishedAt: "2026-12-20T09:30:00.000Z",
    summary: "Short text with <b>tags</b>",
    contentHtml: null,
    author: "Ágnes Kovács",
    categories: ["Culture & Arts"],
    image: null,
    ...overrides,
  };
}

describe("rssXml", () => {
  it("declares RSS 2.0, UTF-8 and the namespaces the items use", () => {
    const xml = rssXml(channel, [item()]);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain(
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"',
    );
    expect(xml).toContain(
      'xmlns:content="http://purl.org/rss/1.0/modules/content/"',
    );
    expect(xml).toContain('xmlns:dc="http://purl.org/dc/elements/1.1/"');
    expect(xml).toContain('xmlns:media="http://search.yahoo.com/mrss/"');
  });

  it("escapes the channel metadata and links it to its own feed address", () => {
    const xml = rssXml(channel, []);

    expect(xml).toContain("<title>Daily &amp; Co &lt;News&gt;</title>");
    expect(xml).toContain(
      "<description>Independent &quot;reporting&quot;</description>",
    );
    expect(xml).toContain(
      '<atom:link href="https://news.example/rss.xml" rel="self" type="application/rss+xml"/>',
    );
  });

  it("uses the newest item's publication date as lastBuildDate, never the request time", () => {
    const xml = rssXml(channel, [
      item({ publishedAt: "2026-12-20T09:30:00.000Z" }),
      item({
        publishedAt: "2026-12-01T08:00:00.000Z",
        link: "https://news.example/en/posts/older",
      }),
    ]);

    expect(xml).toContain(
      "<lastBuildDate>Sun, 20 Dec 2026 09:30:00 GMT</lastBuildDate>",
    );
    expect(xml).toContain("<pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>");
  });

  it("omits lastBuildDate when the feed has no items", () => {
    expect(rssXml(channel, [])).not.toContain("lastBuildDate");
  });

  it("identifies each item by its record-based GUID, which is not a permalink, and keeps the canonical link", () => {
    const xml = rssXml(channel, [item()]);

    expect(xml).toContain(
      '<guid isPermaLink="false">nextpress-post-post_1</guid>',
    );
    expect(xml).toContain("<link>https://news.example/en/posts/unicode</link>");
  });

  it("escapes the summary and puts full content in content:encoded as escaped HTML text", () => {
    const xml = rssXml(channel, [
      item({ contentHtml: '<p>Tom &amp; "Jerry"</p><script>x</script>' }),
    ]);

    expect(xml).toContain(
      "<description>Short text with &lt;b&gt;tags&lt;/b&gt;</description>",
    );
    expect(xml).toContain(
      "<content:encoded>&lt;p&gt;Tom &amp;amp; &quot;Jerry&quot;&lt;/p&gt;&lt;script&gt;x&lt;/script&gt;</content:encoded>",
    );
    expect(xml).not.toContain("<script>");
  });

  it("writes author, categories and the cover image as Dublin Core and Media RSS", () => {
    const xml = rssXml(channel, [
      item({
        image: {
          url: "https://news.example/media/cover_1",
          alt: "A harbour & boats",
          width: 1280,
          height: 720,
        },
      }),
    ]);

    expect(xml).toContain("<dc:creator>Ágnes Kovács</dc:creator>");
    expect(xml).toContain("<category>Culture &amp; Arts</category>");
    expect(xml).toContain(
      '<media:content url="https://news.example/media/cover_1" medium="image" width="1280" height="720"><media:description>A harbour &amp; boats</media:description></media:content>',
    );
  });

  it("omits the optional author, description and image elements when they are absent", () => {
    const xml = rssXml(channel, [
      item({ summary: "", author: null, image: null }),
    ]);

    expect(xml).not.toContain("<description>Short");
    expect(xml).not.toContain("dc:creator");
    expect(xml).not.toContain("media:content");
  });
});

describe("feed item mapping", () => {
  const published: PublicFeedItem = {
    id: "post_1",
    slug: "harbour",
    title: "Harbour",
    summary: "Boats return.",
    publishedAt: "2026-12-20T09:30:00.000Z",
    author: { name: "Reporter" },
    taxonomies: [
      { type: "CATEGORY", slug: "news", name: "News" },
      { type: "TAG", slug: "boats", name: "Boats" },
    ],
    cover: {
      url: "/media/cover_1",
      alt: "",
      width: 1280,
      height: 720,
    },
  } as PublicFeedItem;

  it("keeps the GUID when the slug changes, because it derives from the immutable record id", () => {
    const before = feedItem({ ...published, slug: "harbour" }, origin);
    const after = feedItem({ ...published, slug: "harbour-renamed" }, origin);

    expect(after.guid).toBe(before.guid);
    expect(after.link).not.toBe(before.link);
  });

  it("builds canonical links from the trusted origin and includes only category names", () => {
    const mapped = feedItem(published, origin);

    expect(mapped.link).toBe("https://news.example/en/posts/harbour");
    expect(mapped.categories).toEqual(["News"]);
    expect(mapped.author).toBe("Reporter");
    expect(mapped.contentHtml).toBeNull();
  });

  it("resolves a relative cover against the origin and keeps the dimensions", () => {
    expect(feedItem(published, origin).image).toEqual({
      url: "https://news.example/media/cover_1",
      alt: "",
      width: 1280,
      height: 720,
    });
  });

  it("renders the published full content when present", () => {
    const mapped = feedItem(
      {
        ...published,
        content: {
          version: 1,
          blocks: [{ type: "paragraph", children: [{ text: "Body" }] }],
        },
      } as PublicFeedItem,
      origin,
    );

    expect(mapped.contentHtml).toBe("<p>Body</p>");
  });

  it("uses the site name as the channel description when none is set", () => {
    expect(
      feedChannel({ siteName: "News", siteDescription: "" }, origin)
        .description,
    ).toBe("News");
  });
});
