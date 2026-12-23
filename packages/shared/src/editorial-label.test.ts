import { describe, expect, it } from "vitest";

import { EditorialSnapshotSchema } from "./editorial/editorial-snapshot";
import { EDITORIAL_LABELS, EditorialLabelSchema } from "./editorial-label";

describe("editorial labels", () => {
  it("accepts only the four supported labels", () => {
    expect(EDITORIAL_LABELS).toEqual([
      "EXCLUSIVE",
      "OPINION",
      "ANALYSIS",
      "LIVE",
    ]);
    expect(EditorialLabelSchema.safeParse("BREAKING").success).toBe(false);
    expect(EditorialLabelSchema.safeParse("LIVE").success).toBe(true);
  });

  it("defaults an absent editorial label to none", () => {
    const legacy = EditorialSnapshotSchema.shape.fields.parse({
      title: "Old",
      slug: "old",
      excerpt: null,
      content: "",
      pageDocument: null,
      layout: "STANDARD",
      inHeaderMenu: false,
      inFooterMenu: false,
      parentId: null,
      listingKind: null,
      listingTaxonomyId: null,
      eventStart: null,
      eventEnd: null,
      eventLocation: null,
      registrationUrl: null,
      redirectTo: null,
    });

    expect(legacy.editorialLabel).toBeNull();
  });
});
