import { describe, expect, it } from "vitest";

import { postWorkingPatch } from "./post.client";

import type { PostFormValues } from "@/features/content/editor/contracts";

const values: PostFormValues = {
  status: "DRAFT",
  slug: "story",
  title: "Story",
  excerpt: [],
  content: [],
  tags: [{ id: "tag", name: "Tag", slug: "tag" }],
  categories: [{ id: "news", name: "News", slug: "news" }],
  cover: null,
  publishedAt: null,
};

describe("post save payload", () => {
  it("sends the selected categories as category IDs, separate from the tag IDs", () => {
    expect(postWorkingPatch(values)).toMatchObject({
      tagIds: ["tag"],
      categoryIds: ["news"],
    });
  });

  it("sends no categories when the post has none, so an empty selection clears them", () => {
    expect(postWorkingPatch({ ...values, categories: [] })).toMatchObject({
      categoryIds: [],
    });
  });
});
