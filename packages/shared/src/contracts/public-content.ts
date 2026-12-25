import { z } from "zod";

import { RSS_POST_LIMITS, RssContentModeSchema } from "../discovery-settings";
import {
  ContentSlugSchema,
  PageTypeSchema,
  RichDocumentSchema,
} from "../editorial/content";
import { PageDocumentSchema } from "../editorial/page-document";
import { EditorialLabelSchema } from "../editorial-label";
import {
  GalleryImageSchema,
  ImageVariantSchema,
  MediaIdSchema,
  maxGalleryImages,
} from "../media";
import { MAX_POSTS_PER_PAGE } from "../post-listing-settings";
import { date } from "./shared-fields";

export const PublicCoverSchema = z
  .strictObject({
    url: z.string().regex(/^\/(?!\/)/),
    alt: z.string(),
    decorative: z.literal(true).optional(),
    gif: z.literal(true).optional(),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
    variants: z.array(ImageVariantSchema).optional(),
  })
  .nullable();

export const PublicTaxonomySchema = z.strictObject({
  type: z.enum(["TAG", "CATEGORY"]),
  slug: z.string(),
  name: z.string(),
});
export const PublicTaxonomyParamsSchema = z.strictObject({
  type: z.enum(["TAG", "CATEGORY"]),
  slug: z
    .string()
    .refine((slug) => slug === slug.trim())
    .pipe(ContentSlugSchema),
});

const publicSummary = {
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  publishedAt: date,
  author: z.strictObject({ name: z.string() }).nullable(),
  taxonomies: z.array(PublicTaxonomySchema),
};
// Optional so older payloads still parse; present for every post in current responses.
const readingTime = z.number().int().positive().nullable().optional();
export const PublicPostSummarySchema = z.strictObject({
  ...publicSummary,
  readingMinutes: readingTime,
  // Optional so older payloads still parse; null or absent means no label.
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  cover: PublicCoverSchema.optional(),
});
export const PublicContentSchema = z.strictObject({
  canonicalPath: z.string().startsWith("/").optional(),
  // Set while the page is the published Homepage base: its own URL redirects to the Homepage.
  redirectTo: z.literal("/").optional(),
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  pageType: PageTypeSchema.optional(),
  gallery: z.array(GalleryImageSchema).max(maxGalleryImages).optional(),
  gifMediaIds: z.array(MediaIdSchema).optional(),
  contentMedia: z
    .array(
      z.object({
        id: MediaIdSchema,
        width: z.number().int().nullable(),
        height: z.number().int().nullable(),
        variants: z.array(ImageVariantSchema),
      }),
    )
    .optional(),
  postsFilter: PublicTaxonomyParamsSchema.optional(),
  pageDocument: PageDocumentSchema.nullable().optional(),
  ...publicSummary,
  intro: RichDocumentSchema.optional(),
  content: RichDocumentSchema,
  cover: PublicCoverSchema,
});

export const PublicContentIndexQuerySchema = z.object({
  kind: z.enum(["PAGE", "POST"]).optional(),
  taxonomyId: z.string().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export const PublicContentIndexSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      type: z.enum(["PAGE", "POST"]),
      canonicalPath: z.string().startsWith("/").optional(),
      slug: ContentSlugSchema,
      title: z.string(),
      updatedAt: z.iso.datetime(),
    }),
  ),
  hasMore: z.boolean(),
});
export const PublicPostBatchSchema = z.strictObject({
  posts: z.array(PublicPostSummarySchema),
  hasMore: z.boolean(),
  // Total published posts matching the request filter, for numbered pagination.
  total: z.number().int().nonnegative(),
});
/** The stories immediately before (newer) and after (older) a published post, in list order. */
export const PublicPostNeighboursSchema = z.strictObject({
  newer: z.strictObject({ slug: z.string(), title: z.string() }).nullable(),
  older: z.strictObject({ slug: z.string(), title: z.string() }).nullable(),
});
export const PublicTaxonomyBatchSchema = PublicPostBatchSchema.extend({
  taxonomy: PublicTaxonomySchema,
});
/** A taxonomy definition with the number of publicly visible posts assigned to it. */
const PublicTaxonomyDirectoryEntrySchema = (type: "TAG" | "CATEGORY") =>
  PublicTaxonomySchema.extend({
    type: z.literal(type),
    slug: PublicTaxonomyParamsSchema.shape.slug,
    postCount: z.number().int().min(1),
  });
export const PublicTagBatchSchema = z.strictObject({
  tags: z
    .array(PublicTaxonomyDirectoryEntrySchema("TAG"))
    .max(MAX_POSTS_PER_PAGE),
  hasMore: z.boolean(),
  total: z.number().int().nonnegative(),
});
export const PublicCategoryBatchSchema = z.strictObject({
  categories: z
    .array(PublicTaxonomyDirectoryEntrySchema("CATEGORY"))
    .max(MAX_POSTS_PER_PAGE),
  hasMore: z.boolean(),
  total: z.number().int().nonnegative(),
});

/**
 * A post in the RSS feed. The immutable record id identifies the item across slug changes; full content
 * is present only in full-content mode.
 */
export const PublicFeedItemSchema = PublicPostSummarySchema.extend({
  id: z.string().min(1).max(128),
  content: RichDocumentSchema.optional(),
});
export const PublicFeedSchema = z.strictObject({
  contentMode: RssContentModeSchema,
  items: z.array(PublicFeedItemSchema).max(RSS_POST_LIMITS.max),
});
