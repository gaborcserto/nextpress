import { readingMinutes } from "@nextpress/shared/content";
import { slugify } from "@nextpress/shared/slugify";

import { parsePublicRichContent } from "./rich-content";

import type { RichDocument } from "@nextpress/shared/content";

export type ArticleOutlineEntry = {
  id: string;
  text: string;
  level: 2 | 3;
};

export type ArticleOutline = {
  /** Second- and third-level headings, in reading order, for the table of contents. */
  entries: ArticleOutlineEntry[];
  /** Anchor ids keyed by block index, so the renderer assigns the same ids the table of contents links to. */
  headingIds: ReadonlyMap<number, string>;
  /** Null when the article has no text to estimate from. */
  minutes: number | null;
};

/**
 * Builds the reader's outline from the stored document. Anchors derive from the heading text and
 * its order, so they stay stable across renders and repeated headings receive a numeric suffix.
 */
export function articleOutline(
  content: RichDocument | string | null,
): ArticleOutline {
  const document = parsePublicRichContent(content);
  const entries: ArticleOutlineEntry[] = [];
  const headingIds = new Map<number, string>();
  const used = new Set<string>();

  document.blocks.forEach((block, index) => {
    if (block.type !== "heading" || (block.level !== 2 && block.level !== 3)) {
      return;
    }

    const text = block.children
      .map((leaf) => leaf.text)
      .join("")
      .trim();

    if (!text) {
      return;
    }

    const base = `article-${slugify(text) || "section"}`;
    let id = base;

    for (let suffix = 2; used.has(id); suffix += 1) {
      id = `${base}-${suffix}`;
    }

    used.add(id);
    headingIds.set(index, id);
    entries.push({ id, text, level: block.level });
  });

  return {
    entries,
    headingIds,
    minutes: readingMinutes(document),
  };
}
