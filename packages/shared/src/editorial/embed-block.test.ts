import { describe, expect, it } from "vitest";

import {
  parsePublicRichContent,
  readRichContent,
  RichDocumentSchema,
  richContentDocumentIds,
  richContentMediaIds,
  richContentText,
  serializeRichContent,
  SerializedRichContentSchema,
} from "./content";

const canonicalEmbed = {
  type: "embed",
  provider: "youtube",
  kind: "video",
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  contentId: "dQw4w9WgXcQ",
  children: [{ text: "" }],
};

describe("embed blocks in rich content", () => {
  it("stores a canonical embed reference and round-trips it through the serialized document", () => {
    const serialized = serializeRichContent([canonicalEmbed]);

    expect(JSON.parse(serialized).blocks).toEqual([canonicalEmbed]);
    expect(RichDocumentSchema.parse(JSON.parse(serialized)).blocks[0]).toEqual(
      canonicalEmbed,
    );
  });

  it("accepts an optional alignment for a stored embed", () => {
    expect(() =>
      serializeRichContent([{ ...canonicalEmbed, align: "center" }]),
    ).not.toThrow();
  });

  it.each([
    [
      "a non-canonical address",
      { ...canonicalEmbed, url: "https://youtu.be/dQw4w9WgXcQ" },
    ],
    [
      "a different identifier than the address",
      { ...canonicalEmbed, contentId: "aaaaaaaaaaa" },
    ],
    [
      "a provider that does not own the address",
      { ...canonicalEmbed, provider: "vimeo" },
    ],
    [
      "a kind that does not match the address",
      { ...canonicalEmbed, kind: "short" },
    ],
    [
      "an address on an unsupported host",
      {
        ...canonicalEmbed,
        url: "https://example.com/watch?v=dQw4w9WgXcQ",
        contentId: "dQw4w9WgXcQ",
      },
    ],
    [
      "arbitrary frame markup in place of an address",
      {
        ...canonicalEmbed,
        url: '<iframe src="https://evil.example"></iframe>',
      },
    ],
    ["a javascript URL", { ...canonicalEmbed, url: "javascript:alert(1)" }],
    [
      "provider HTML alongside the reference",
      { ...canonicalEmbed, html: "<script>alert(1)</script>" },
    ],
    [
      "text inside the embed block",
      { ...canonicalEmbed, children: [{ text: "caption" }] },
    ],
    ["an unknown provider", { ...canonicalEmbed, provider: "myspace" }],
  ])("rejects %s", (_label, block) => {
    expect(() => serializeRichContent([block])).toThrow();
  });

  it("rejects stored embed JSON that the write boundary would not produce", () => {
    const value = JSON.stringify({
      version: 1,
      blocks: [{ ...canonicalEmbed, url: "https://evil.example/x" }],
    });

    expect(() => SerializedRichContentSchema.parse(value)).toThrow();
  });

  it("omits corrupt embed content from public presentation instead of rendering it", () => {
    const document = parsePublicRichContent(
      JSON.stringify({
        version: 1,
        blocks: [{ ...canonicalEmbed, url: "https://evil.example/x" }],
      }),
    );

    expect(document.blocks).toEqual([
      { type: "paragraph", children: [{ text: "" }] },
    ]);
  });

  it("lists only real media and document references beside an embed, so revisions and drafts reference nothing for it", () => {
    const serialized = serializeRichContent([
      canonicalEmbed,
      {
        type: "image",
        mediaId: "media-1",
        alt: "Cover",
        children: [{ text: "" }],
      },
    ]);

    expect(richContentMediaIds(serialized)).toEqual(["media-1"]);
    expect(richContentDocumentIds(serialized)).toEqual([]);
  });

  it("keeps embeds out of the reading text", () => {
    const document = RichDocumentSchema.parse({
      version: 1,
      blocks: [
        { type: "paragraph", children: [{ text: "Before" }] },
        canonicalEmbed,
        { type: "paragraph", children: [{ text: "After" }] },
      ],
    });

    expect(richContentText(document)).toBe("Before\nAfter");
  });

  it("keeps existing content readable without any embed blocks", () => {
    expect(
      readRichContent(
        JSON.stringify([{ type: "paragraph", children: [{ text: "Legacy" }] }]),
      ),
    ).toEqual({
      version: 1,
      blocks: [{ type: "paragraph", children: [{ text: "Legacy" }] }],
    });
  });
});
