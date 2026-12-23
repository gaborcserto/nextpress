import { describe, expect, it } from "vitest";

import { PageSchema, PageUpdateSchema, TagIdsSchema } from "../api-contracts";
import { EMPTY_RICH_CONTENT } from "./content";
import {
  canonicalEditorialJson,
  EditorialSnapshotSchema,
} from "./editorial-contracts";
import { RevisionInputSchema, RevisionListSchema } from "./revisions";

const snapshot = {
  schemaVersion: 1,
  fields: {
    title: "Title",
    slug: "title",
    excerpt: null,
    editorialLabel: "EXCLUSIVE",
    homepageComposition: null,
    content: "Literal <script>alert(1)</script>",
    pageDocument: null,
    layout: "STANDARD",
    inHeaderMenu: true,
    inFooterMenu: false,
    parentId: "parent",
    listingKind: "EVENTS",
    listingTaxonomyId: "category",
    eventStart: "2026-03-29T01:30:00Z",
    eventEnd: "2026-10-25T01:30:00Z",
    eventLocation: "Hidden location",
    registrationUrl: "https://example.invalid/register",
    redirectTo: "/kept",
  },
  relationships: {
    coverId: "cover",
    tagIds: ["tag"],
    categoryIds: ["category"],
    gallery: [
      { mediaId: "second", sort: 0 },
      { mediaId: "first", sort: 1 },
    ],
  },
  extensions: { schemaVersion: 1, values: {} },
};

describe("versioned full snapshot", () => {
  it("round trips every stored field, hidden properties and ordered relationships", () => {
    expect(EditorialSnapshotSchema.parse(snapshot)).toEqual(snapshot);
  });

  it("serializes object keys in canonical order so equal snapshots share one identity", () => {
    expect(canonicalEditorialJson({ b: null, a: [2, 1] })).toBe(
      canonicalEditorialJson({ a: [2, 1], b: null }),
    );
    expect(canonicalEditorialJson({ b: null, a: [2, 1] })).toBe(
      '{"a":[2,1],"b":null}',
    );
  });
});

describe("page contracts used by the editor", () => {
  it("keeps the page create and update contracts unchanged", () => {
    expect(
      PageSchema.parse({
        title: "Old",
        slug: "old",
        type: "POST",
        status: "DRAFT",
      }),
    ).toMatchObject({ tagIds: [], content: EMPTY_RICH_CONTENT });
    expect(
      PageUpdateSchema.parse({ expectedVersion: 0, status: "PUBLISHED" }),
    ).toEqual({ expectedVersion: 0, status: "PUBLISHED" });
    expect(TagIdsSchema.parse(["tag"])).toEqual(["tag"]);
    const legacy = {
      title: "Old",
      slug: "old",
      content: EMPTY_RICH_CONTENT,
      excerpt: EMPTY_RICH_CONTENT,
      layout: "STANDARD",
      pageDocument: null,
    };
    expect(
      RevisionInputSchema.safeParse({ ...legacy, expectedVersion: 0 }).success,
    ).toBe(true);
    expect(
      RevisionListSchema.safeParse({
        version: 0,
        current: { ...legacy, updatedAt: "2026-11-12T00:00:00Z" },
        revisions: [],
      }).success,
    ).toBe(true);
  });
});
