import { expect, it } from "vitest";

import {
  PublicCategoryBatchSchema,
  PublicTaxonomyBatchSchema,
  PublicTagBatchSchema,
  PublicTaxonomyParamsSchema,
} from "./api-contracts";

it.each(["news", "arvizturo", "a-1"])(
  "accepts canonical taxonomy slug %s",
  (slug) => {
    expect(
      PublicTaxonomyParamsSchema.safeParse({ type: "TAG", slug }).success,
    ).toBe(true);
  },
);
it.each(["", " news ", "../private", "a/b", "UPPER", "a%2Fb", "a".repeat(201)])(
  "rejects invalid taxonomy slug %s",
  (slug) => {
    expect(
      PublicTaxonomyParamsSchema.safeParse({ type: "TAG", slug }).success,
    ).toBe(false);
  },
);
it("keeps taxonomy archives explicit and rejects administrative fields", () => {
  const batch = {
    taxonomy: { type: "CATEGORY", slug: "design", name: "Design" },
    posts: [],
    hasMore: false,
    total: 0,
  };
  expect(PublicTaxonomyBatchSchema.parse(batch)).toEqual(batch);
  expect(
    PublicTaxonomyBatchSchema.safeParse({
      ...batch,
      taxonomy: { ...batch.taxonomy, id: "private" },
    }).success,
  ).toBe(false);
  expect(
    PublicTaxonomyParamsSchema.safeParse({ type: "PRIVATE", slug: "design" })
      .success,
  ).toBe(false);
});

it("bounds public tag collections and rejects invalid or internal entries", () => {
  const tag = { type: "TAG", slug: "news", name: "News", postCount: 2 };
  expect(
    PublicTagBatchSchema.safeParse({ tags: [tag], hasMore: false, total: 1 })
      .success,
  ).toBe(true);
  expect(
    PublicTagBatchSchema.safeParse({
      tags: Array.from({ length: 51 }, () => tag),
      hasMore: true,
      total: 51,
    }).success,
  ).toBe(false);

  for (const invalid of [
    { ...tag, type: "CATEGORY" },
    { ...tag, slug: "../bad" },
    { ...tag, id: "internal" },
    { ...tag, postCount: 0 },
  ]) {
    expect(
      PublicTagBatchSchema.safeParse({
        tags: [invalid],
        hasMore: false,
        total: 1,
      }).success,
    ).toBe(false);
  }
});

it("lists categories with visible post counts and rejects tag entries", () => {
  const category = {
    type: "CATEGORY",
    slug: "design",
    name: "Design",
    postCount: 3,
  };
  expect(
    PublicCategoryBatchSchema.safeParse({
      categories: [category],
      hasMore: false,
      total: 1,
    }).success,
  ).toBe(true);
  expect(
    PublicCategoryBatchSchema.safeParse({
      categories: [{ ...category, type: "TAG" }],
      hasMore: false,
      total: 1,
    }).success,
  ).toBe(false);
});
