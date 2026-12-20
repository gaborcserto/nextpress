import { describe, expect, it } from "vitest";

import {
  ContentSlugSchema,
  readRichContent,
  richContentText,
  richContentMediaIds,
  richContentDocumentIds,
  serializeRichContent,
  SerializedRichContentSchema,
  textDocument,
  isPagePath,
  maxPageDepth,
  readingMinutesFromContent,
} from "./content";

describe("rich content contract", () => {
  const blocks = [
    {
      type: "heading",
      level: 2,
      align: "center",
      children: [{ text: "Title", bold: true }],
    },
    {
      type: "bulleted-list",
      children: [
        { type: "list-item", children: [{ text: "Item", italic: true }] },
      ],
    },
    {
      type: "code-block",
      children: [{ text: "<script>literal</script>", code: true }],
    },
  ];

  it("preserves blocks, lists, marks and alignment across canonical serialization", () => {
    const encoded = serializeRichContent(blocks);
    expect(readRichContent(encoded)).toEqual({ version: 1, blocks });
    expect(SerializedRichContentSchema.parse(encoded)).toBe(encoded);
    expect(richContentText(readRichContent(encoded))).toBe(
      "Title\nItem\n<script>literal</script>",
    );
  });

  it("serializes image nodes while excluding them from summary text", () => {
    const imageBlock = {
      type: "image",
      mediaId: "cover-1",
      alt: "Mountain view",
      children: [{ text: "" }],
    };
    const encoded = serializeRichContent([
      { type: "paragraph", children: [{ text: "Lead" }] },
      imageBlock,
    ]);

    expect(readRichContent(encoded).blocks[1]).toEqual(imageBlock);
    expect(richContentText(readRichContent(encoded))).toBe("Lead");
    expect(richContentMediaIds(encoded)).toEqual(["cover-1"]);
  });

  it("extracts supported media document links for reference validation", () => {
    const encoded = serializeRichContent([
      {
        type: "paragraph",
        children: [{ text: "PDF", href: "/media/report-1" }],
      },
    ]);

    expect(richContentDocumentIds(encoded)).toEqual(["report-1"]);
  });

  it("isolates legacy array and literal text compatibility to reads", () => {
    expect(readRichContent(JSON.stringify(blocks))).toEqual({
      version: 1,
      blocks,
    });
    expect(readRichContent("<p onclick='bad()'>Old HTML</p>")).toEqual(
      textDocument("<p onclick='bad()'>Old HTML</p>"),
    );
    expect(readRichContent(null)).toEqual(textDocument());
    expect(
      SerializedRichContentSchema.safeParse(JSON.stringify(blocks)).success,
    ).toBe(false);
    expect(SerializedRichContentSchema.safeParse("Old text").success).toBe(
      false,
    );
  });

  it.each([
    "[",
    "[]",
    '{"version":2,"blocks":[]}',
    JSON.stringify({
      version: 1,
      blocks: [{ type: "paragraph", children: [] }],
    }),
    JSON.stringify({
      version: 1,
      blocks: [{ type: "html", children: [{ text: "unsafe" }] }],
    }),
    JSON.stringify({
      version: 1,
      blocks: [
        { type: "paragraph", onclick: "bad()", children: [{ text: "unsafe" }] },
      ],
    }),
    JSON.stringify({
      version: 1,
      blocks: [{ type: "heading", level: 1, children: [{ text: "bad" }] }],
    }),
  ])("rejects malformed or unsupported documents: %s", (value) => {
    expect(SerializedRichContentSchema.safeParse(value).success).toBe(false);
    expect(() => readRichContent(value)).toThrow();
  });

  it("rejects oversized input and nesting outside the editor's supported list structure", () => {
    expect(
      SerializedRichContentSchema.safeParse("x".repeat(1_000_001)).success,
    ).toBe(false);
    expect(() =>
      serializeRichContent([{ type: "paragraph", children: blocks }]),
    ).toThrow();
  });
});

describe("persisted reading time", () => {
  const words = (count: number) =>
    Array.from({ length: count }, () => "word").join(" ");

  it("stores no minutes for empty or missing content", () => {
    expect(readingMinutesFromContent(null)).toBeNull();
    expect(readingMinutesFromContent("")).toBeNull();
    expect(
      readingMinutesFromContent(
        serializeRichContent([{ type: "paragraph", children: [{ text: "" }] }]),
      ),
    ).toBeNull();
  });

  it("rounds up at the shared 230 words-per-minute rate, with a one-minute minimum", () => {
    const paragraph = (count: number) =>
      serializeRichContent([
        { type: "paragraph", children: [{ text: words(count) }] },
      ]);

    expect(readingMinutesFromContent(paragraph(1))).toBe(1);
    expect(readingMinutesFromContent(paragraph(230))).toBe(1);
    expect(readingMinutesFromContent(paragraph(231))).toBe(2);
  });

  it("treats legacy or malformed content as literal text instead of failing", () => {
    expect(readingMinutesFromContent("<p>Hello</p>")).toBe(1);
  });
});

describe("content slugs", () => {
  it.each(["", "UPPER", "a/b", "a%2Fb", "a--b", "-a", "a-", "é", "!!!"])(
    "rejects %s",
    (slug) => {
      expect(ContentSlugSchema.safeParse(slug).success).toBe(false);
    },
  );
  it("accepts canonical single-segment slugs", () => {
    expect(ContentSlugSchema.parse("hello-world-2")).toBe("hello-world-2");
  });
});

describe("public Page paths", () => {
  it("allows bounded branches with ordinary slug segments", () => {
    expect(isPagePath(["company", "team"])).toBe(true);
    expect(
      isPagePath(Array.from({ length: maxPageDepth }, () => "level")),
    ).toBe(true);
    expect(
      isPagePath(Array.from({ length: maxPageDepth + 1 }, () => "level")),
    ).toBe(false);
  });

  it("protects reserved roots without blocking the same word below a Page", () => {
    expect(isPagePath(["posts", "example"])).toBe(false);
    expect(isPagePath(["company", "posts"])).toBe(true);
    expect(isPagePath(["company", ".."])).toBe(false);
  });
});
