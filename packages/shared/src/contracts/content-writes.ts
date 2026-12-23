import { z } from "zod";

import {
  ContentLayoutSchema,
  ContentSlugSchema,
  EMPTY_RICH_CONTENT,
  SerializedRichContentSchema,
} from "../editorial/content";
import { PageDocumentSchema } from "../editorial/page-document";
import { EditorialLabelSchema } from "../editorial-label";
import { HomepageSettingsSchema } from "../homepage-settings";
import { GalleryIdsSchema, MediaIdSchema } from "../media";

export const TagIdsSchema = z
  .array(z.string().trim().min(1).max(64))
  .max(100, "At most 100 tags may be assigned")
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate tag IDs are not allowed",
  )
  .default([]);

export const TagCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
});
export const TagUpdateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  slug: ContentSlugSchema,
});

const contentWriteFields = {
  type: z.enum(["PAGE", "POST"]),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: ContentSlugSchema,
  title: z.string().trim().min(1).max(300),
  excerpt: SerializedRichContentSchema.pipe(z.string().max(10_000)),
  content: SerializedRichContentSchema,
  layout: ContentLayoutSchema,
  listingTaxonomyId: z.string().trim().min(1).max(191).nullable(),
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  editorialLabel: EditorialLabelSchema.nullable(),
};

/** Create PAGE / POST */
export const PageSchema = z.object({
  type: contentWriteFields.type,
  status: contentWriteFields.status,
  slug: contentWriteFields.slug,
  title: contentWriteFields.title,
  excerpt: contentWriteFields.excerpt.default(EMPTY_RICH_CONTENT),
  content: contentWriteFields.content.default(EMPTY_RICH_CONTENT),
  layout: contentWriteFields.layout.optional(),
  listingTaxonomyId: contentWriteFields.listingTaxonomyId.optional(),
  inHeaderMenu: contentWriteFields.inHeaderMenu.optional(),
  inFooterMenu: contentWriteFields.inFooterMenu.optional(),
  publishedAt: contentWriteFields.publishedAt.optional(),
  editorialLabel: contentWriteFields.editorialLabel.optional(),
  homepageComposition: HomepageSettingsSchema.nullable().optional(),
  coverId: MediaIdSchema.nullable().optional(),
  pageDocument: PageDocumentSchema.optional(),
  galleryIds: GalleryIdsSchema.optional(),

  tagIds: TagIdsSchema,
});

export type PageCreateInput = Omit<z.infer<typeof PageSchema>, "tagIds">;

/** Update PAGE / POST */
export const PageUpdateSchema = z.object({
  expectedVersion: z.number().int().min(0).max(2_147_483_646),
  coverId: MediaIdSchema.nullable().optional(),
  pageDocument: PageDocumentSchema.optional(),
  galleryIds: GalleryIdsSchema.optional(),
  type: contentWriteFields.type.optional(),
  status: contentWriteFields.status.optional(),
  slug: contentWriteFields.slug.optional(),
  title: contentWriteFields.title.optional(),
  excerpt: contentWriteFields.excerpt.optional(),
  content: contentWriteFields.content.optional(),
  layout: contentWriteFields.layout.optional(),
  listingTaxonomyId: contentWriteFields.listingTaxonomyId.optional(),
  inHeaderMenu: contentWriteFields.inHeaderMenu.optional(),
  inFooterMenu: contentWriteFields.inFooterMenu.optional(),
  publishedAt: contentWriteFields.publishedAt.optional(),
  editorialLabel: contentWriteFields.editorialLabel.optional(),
  homepageComposition: HomepageSettingsSchema.nullable().optional(),

  tagIds: TagIdsSchema.removeDefault().optional(),
});

export type PageUpdateInput = Omit<z.infer<typeof PageUpdateSchema>, "tagIds">;

/** Bulk Publish, Move to draft and Add tag over the selected rows of one list. */
const bulkContentItems = z
  .array(
    z.object({
      id: z.string().trim().min(1).max(191),
      expectedVersion: z.number().int().min(0).max(2_147_483_646),
    }),
  )
  .min(1)
  .max(100)
  .refine(
    (items) => new Set(items.map(({ id }) => id)).size === items.length,
    "Each content item may appear once",
  );

export const BulkContentCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("publish"),
    items: bulkContentItems,
  }),
  z.strictObject({
    action: z.literal("draft"),
    items: bulkContentItems,
  }),
  z.strictObject({
    action: z.literal("addTag"),
    items: bulkContentItems,
    tagId: z.string().trim().min(1).max(191),
  }),
]);
export type BulkContentCommand = z.infer<typeof BulkContentCommandSchema>;

export const BulkContentResultSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      outcome: z.enum(["updated", "unchanged", "failed"]),
      code: z.string().optional(),
    }),
  ),
});
export type BulkContentResult = z.infer<typeof BulkContentResultSchema>;
