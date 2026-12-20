import { describe, expect, it } from "vitest";

import {
  DraftPatchSchema,
  EditorialSnapshotSchema,
} from "./editorial/editorial-snapshot";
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

  it("does not clear the stored label when a draft patch omits it", () => {
    expect(DraftPatchSchema.parse({ title: "Updated" })).not.toHaveProperty(
      "editorialLabel",
    );
    expect(DraftPatchSchema.parse({ editorialLabel: null })).toEqual({
      editorialLabel: null,
    });
  });

  it("reads snapshots saved before labels existed as having no label", () => {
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
