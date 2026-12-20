import { describe, expect, it } from "vitest";

import { articleOutline } from "./article-outline";

import type { RichBlock, RichDocument } from "@nextpress/shared/content";

function paragraph(text: string): RichBlock {
  return { type: "paragraph", children: [{ text }] };
}

function heading(level: 2 | 3 | 4, text: string): RichBlock {
  return { type: "heading", level, children: [{ text }] };
}

function document(blocks: RichBlock[]): RichDocument {
  return { version: 1, blocks };
}

describe("articleOutline", () => {
  it("lists second and third level headings with stable, unique anchors", () => {
    const outline = articleOutline(
      document([
        heading(2, "Same"),
        paragraph("Body text."),
        heading(3, "Same"),
        heading(4, "Too deep"),
        heading(2, "Ők és űk"),
      ]),
    );

    expect(outline.entries).toEqual([
      { id: "article-same", text: "Same", level: 2 },
      { id: "article-same-2", text: "Same", level: 3 },
      { id: "article-ok-es-uk", text: "Ők és űk", level: 2 },
    ]);
  });

  it("maps anchors to block positions so the renderer assigns the same ids", () => {
    const outline = articleOutline(
      document([
        heading(2, "First"),
        paragraph("Body text."),
        heading(4, "Not in the contents"),
        heading(3, "Second"),
      ]),
    );

    expect(outline.headingIds.get(0)).toBe("article-first");
    expect(outline.headingIds.get(2)).toBeUndefined();
    expect(outline.headingIds.get(3)).toBe("article-second");
  });

  it("skips headings without text", () => {
    const outline = articleOutline(
      document([heading(2, "   "), paragraph("Body text.")]),
    );

    expect(outline.entries).toEqual([]);
    expect(outline.headingIds.size).toBe(0);
  });

  it("estimates reading time from the article text, rounding up", () => {
    expect(
      articleOutline(document([paragraph("word ".repeat(460))])).minutes,
    ).toBe(2);
    expect(
      articleOutline(document([paragraph("word ".repeat(461))])).minutes,
    ).toBe(3);
  });

  it("reports no reading time for an article without text", () => {
    expect(articleOutline(document([paragraph("")])).minutes).toBeNull();
  });
});
