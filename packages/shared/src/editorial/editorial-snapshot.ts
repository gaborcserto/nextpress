import { z } from "zod";

import { TagIdsSchema } from "../api-contracts";
import { EditorialLabelSchema } from "../editorial-label";
import { HomepageSettingsSchema } from "../homepage-settings";
import { ContentLayoutSchema } from "./content";
import { PageDocumentSchema } from "./page-document";

export const EditorialReferenceSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const EditorialVersionSchema = z
  .number()
  .int()
  .min(0)
  .max(2_147_483_646);
const instant = z.iso.datetime({ offset: true });
const nullableReference = EditorialReferenceSchema.nullable();
const relationshipIds = TagIdsSchema.removeDefault();
const storedRelationshipIds = z
  .array(z.string())
  .refine(
    (ids) => ids.every((id) => id === id.trim()),
    "Stored references must not require normalization",
  )
  .pipe(relationshipIds);
const gallery = z
  .array(
    z.strictObject({
      mediaId: EditorialReferenceSchema,
      sort: z.number().int().min(0).max(2_147_483_646),
    }),
  )
  .max(100)
  .refine(
    (items) => new Set(items.map((item) => item.mediaId)).size === items.length,
    "Duplicate gallery media",
  );

const storedFields = {
  title: z.string(),
  slug: z.string(),
  excerpt: z.string().nullable(),
  content: z.string(),
  // Snapshots saved before labels existed have no label, which is the same as null.
  editorialLabel: EditorialLabelSchema.nullable().default(null),
  // Only the Home page has a composition; other pages keep null.
  homepageComposition: HomepageSettingsSchema.nullable().default(null),
  pageDocument: PageDocumentSchema.nullable(),
  layout: ContentLayoutSchema,
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  parentId: nullableReference,
  listingKind: z.enum(["POSTS", "PRODUCTS", "EVENTS"]).nullable(),
  listingTaxonomyId: nullableReference,
  eventStart: instant.nullable(),
  eventEnd: instant.nullable(),
  eventLocation: z.string().nullable(),
  registrationUrl: z.string().nullable(),
  redirectTo: z.string().nullable(),
};
const relationships = {
  coverId: nullableReference,
  tagIds: storedRelationshipIds,
  categoryIds: storedRelationshipIds,
  gallery,
};

function distinctTaxonomyTypes(value: {
  tagIds?: string[];
  categoryIds?: string[];
}) {
  return !value.tagIds?.some((id) => value.categoryIds?.includes(id));
}

/** No extension features are supported yet. Unknown stored envelopes require preservation. */
export const EditorialFieldSchema = z.enum([
  "title",
  "slug",
  "excerpt",
  "editorialLabel",
  "homepageComposition",
  "content",
  "pageDocument",
  "layout",
  "inHeaderMenu",
  "inFooterMenu",
  "parentId",
  "listingKind",
  "listingTaxonomyId",
  "eventStart",
  "eventEnd",
  "eventLocation",
  "registrationUrl",
  "redirectTo",
  "coverId",
  "tagIds",
  "categoryIds",
  "gallery",
  "extensions",
]);

export const EditorialSnapshotSchema = z.strictObject({
  schemaVersion: z.literal(1),
  fields: z.strictObject(storedFields),
  relationships: z
    .strictObject(relationships)
    .refine(distinctTaxonomyTypes, "TAG and CATEGORY IDs must be disjoint"),
  extensions: z.strictObject({
    schemaVersion: z.literal(1),
    values: z.strictObject({}),
  }),
});
export type EditorialSnapshot = z.infer<typeof EditorialSnapshotSchema>;

/** UTF-8 JSON, lexicographic object keys; no date, whitespace, array or Unicode normalization. */
export function canonicalEditorialJson(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return JSON.stringify(value);
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${Array.from(value, canonicalEditorialJson).join(",")}]`;
  }

  if (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(
        ([key, item]) =>
          `${JSON.stringify(key)}:${canonicalEditorialJson(item)}`,
      )
      .join(",")}}`;
  }

  throw new Error("Canonical editorial values must be finite JSON");
}
