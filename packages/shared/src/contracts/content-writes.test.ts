import { describe, expect, it } from "vitest";

import {
  CategoryIdsSchema,
  PageSchema,
  PageUpdateSchema,
  TagIdsSchema,
} from "./content-writes";

describe("category IDs in content writes", () => {
  it("rejects a repeated category ID with a category-specific message", () => {
    const result = CategoryIdsSchema.safeParse(["news", "news"]);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Duplicate category IDs are not allowed",
    );
  });

  it("keeps tag and category validation separate", () => {
    expect(TagIdsSchema.safeParse(["news", "news"]).success).toBe(false);
    expect(CategoryIdsSchema.safeParse(["tag", "tag"]).success).toBe(false);
  });

  it("defaults a created post to no categories", () => {
    const parsed = PageSchema.parse({
      type: "POST",
      status: "DRAFT",
      slug: "story",
      title: "Story",
    });

    expect(parsed.categoryIds).toEqual([]);
  });

  it("leaves categories untouched when an update does not send them", () => {
    const parsed = PageUpdateSchema.parse({
      expectedVersion: 1,
      title: "Edit",
    });

    expect(parsed.categoryIds).toBeUndefined();
  });
});
