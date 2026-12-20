import { EMPTY_RICH_CONTENT } from "@nextpress/shared/content";
import { describe, expect, it } from "vitest";

import { previewPublicContent } from "./PreviewPost";

import type { LivePreviewSnapshot } from "@nextpress/shared/revisions";

const draft: LivePreviewSnapshot = {
  title: "Draft article",
  slug: "draft-article",
  content: EMPTY_RICH_CONTENT,
  excerpt: null,
  layout: "STANDARD",
  pageDocument: null,
  publishedAt: null,
  listingTagSlug: null,
  cover: null,
  gallery: [],
};

describe("previewPublicContent", () => {
  it("carries the author and taxonomy names the published article shows", () => {
    const content = previewPublicContent({
      ...draft,
      author: { name: "Ada Editor" },
      taxonomies: [{ type: "TAG", slug: "news", name: "News" }],
    });

    expect(content.author).toEqual({ name: "Ada Editor" });
    expect(content.taxonomies).toEqual([
      { type: "TAG", slug: "news", name: "News" },
    ]);
  });

  it("renders without author or taxonomies when the snapshot has none", () => {
    const content = previewPublicContent(draft);

    expect(content.author).toBeNull();
    expect(content.taxonomies).toEqual([]);
  });
});
