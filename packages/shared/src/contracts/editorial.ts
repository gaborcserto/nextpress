import { z } from "zod";

import { RichBlocksSchema, ContentLayoutSchema } from "../editorial/content";
import { PageDocumentSchema } from "../editorial/page-document";
import { EditorialLabelSchema } from "../editorial-label";
import {
  AdminHomepageSettingsSchema,
  readHomepageSettings,
} from "../homepage-settings";
import { EditorImageSchema } from "../media";
import { date, listingKind, nullableString } from "./shared-fields";

export const TagSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});
export const TagWithUsageSchema = TagSchema.extend({
  usedCount: z.number().int().nonnegative(),
});

const editorialFields = {
  workingVersion: z.number().int().nonnegative(),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: z.string(),
  title: z.string(),
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  content: RichBlocksSchema,
  tags: z.array(TagSchema),
  pageDocument: PageDocumentSchema.nullable().optional(),
  createdAt: date.optional(),
  updatedAt: date.optional(),
  authorName: nullableString.optional(),
};
export const EditorialPostSchema = z.object({
  ...editorialFields,
  categories: z.array(TagSchema).optional(),
  excerpt: RichBlocksSchema,
  publishedAt: date.nullable(),
  cover: EditorImageSchema.nullable(),
});
export const EditorialPageSchema = z.object({
  ...editorialFields,
  // Present for the Home layout only; null for every other page.
  // Read leniently: a composition stored in an earlier shape becomes the defaults instead of failing the editor.
  homepageComposition: z
    .unknown()
    .transform((value) =>
      value === null || value === undefined
        ? null
        : readHomepageSettings(value),
    )
    .optional(),
  homepageReferences: AdminHomepageSettingsSchema.shape.references
    .nullable()
    .optional(),
  cover: EditorImageSchema.nullable().optional(),
  gallery: z.array(EditorImageSchema).optional(),
  publishedAt: date.nullable(),
  type: ContentLayoutSchema,
  parentId: nullableString,
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  listingKind,
  listingTaxonomyId: nullableString,
  listingTag: TagSchema.nullable().optional(),
  eventStart: date.nullable(),
  eventEnd: date.nullable(),
  eventLocation: nullableString,
  registrationUrl: nullableString,
  redirectTo: nullableString,
});
export type EditorialPost = z.infer<typeof EditorialPostSchema>;
export type EditorialPage = z.infer<typeof EditorialPageSchema>;

export const ContentRecordSchema = z.object({
  workingVersion: z.number().int().nonnegative(),
  id: z.string(),
  type: z.enum(["PAGE", "POST"]),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: z.string(),
  title: z.string(),
  excerpt: nullableString,
  content: z.string(),
  layout: ContentLayoutSchema,
  coverId: nullableString,
  authorId: nullableString,
  publishedAt: date.nullable(),
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  parentId: nullableString,
  listingKind,
  listingTaxonomyId: nullableString,
  eventStart: date.nullable(),
  eventEnd: date.nullable(),
  eventLocation: nullableString,
  registrationUrl: nullableString,
  redirectTo: nullableString,
  viewCount: z.number().int(),
  uniqueViewCount: z.number().int(),
  likeCount: z.number().int(),
  lastViewedAt: date.nullable(),
  createdAt: date,
  updatedAt: date,
});
