// @vitest-environment node
import { describe, expect, it } from "vitest";

import { richDocumentHtml } from "./rich-html";

import type { RichDocument } from "@nextpress/shared/content";

const origin = new URL("https://news.example");

function document(blocks: RichDocument["blocks"]): RichDocument {
  return { version: 1, blocks };
}

describe("richDocumentHtml", () => {
  it("renders text marks in the feed HTML subset with escaped text", () => {
    const html = richDocumentHtml(
      document([
        {
          type: "paragraph",
          children: [
            { text: "Plain <b>" },
            { text: "bold", bold: true },
            { text: " italic", italic: true },
          ],
        } as RichDocument["blocks"][number],
      ]),
      origin,
    );

    expect(html).toBe(
      "<p>Plain &lt;b&gt;<strong>bold</strong><em> italic</em></p>",
    );
  });

  it("renders headings, quotes, code and lists", () => {
    const html = richDocumentHtml(
      document([
        { type: "heading", level: 3, children: [{ text: "Title" }] },
        { type: "blockquote", children: [{ text: "Quote" }] },
        { type: "code-block", children: [{ text: "a < b" }] },
        {
          type: "bulleted-list",
          children: [{ type: "list-item", children: [{ text: "one" }] }],
        },
        {
          type: "numbered-list",
          children: [{ type: "list-item", children: [{ text: "two" }] }],
        },
      ] as RichDocument["blocks"]),
      origin,
    );

    expect(html).toBe(
      "<h3>Title</h3><blockquote>Quote</blockquote><pre><code>a &lt; b</code></pre><ul><li>one</li></ul><ol><li>two</li></ol>",
    );
  });

  it("renders images from the public media route with escaped alternative text", () => {
    const html = richDocumentHtml(
      document([
        {
          type: "image",
          mediaId: "media_1",
          alt: 'A "quoted" <image>',
          width: 640,
          height: null,
          children: [{ text: "" }],
        },
      ] as RichDocument["blocks"]),
      origin,
    );

    expect(html).toBe(
      '<figure><img src="https://news.example/media/media_1" alt="A &quot;quoted&quot; &lt;image&gt;" width="640" loading="lazy"></figure>',
    );
  });

  it("links site-relative paths to the canonical locale and HTTPS URLs only", () => {
    const html = richDocumentHtml(
      document([
        {
          type: "paragraph",
          children: [
            { text: "internal", href: "/about" },
            { text: " external", href: "https://example.org/a?b=1&c=2" },
            { text: " mail", href: "mailto:someone@example.org" },
          ],
        } as RichDocument["blocks"][number],
      ]),
      origin,
    );

    expect(html).toContain(
      '<a href="https://news.example/en/about">internal</a>',
    );
    expect(html).toContain(
      '<a href="https://example.org/a?b=1&amp;c=2"> external</a>',
    );
    expect(html).not.toContain("mailto:");
  });

  it("never emits a protocol-relative or script URL", () => {
    const html = richDocumentHtml(
      document([
        {
          type: "paragraph",
          children: [{ text: "x", href: "//evil.example/steal" }],
        } as RichDocument["blocks"][number],
      ]),
      origin,
    );

    expect(html).toBe("<p>x</p>");
  });
});
