import { z } from "zod";

import {
  ContentLayoutSchema,
  ContentSlugSchema,
  SerializedRichContentSchema,
} from "./content";
import { PublicHomepageSchema } from "../api-contracts";
import { WEBSITE_TEMPLATE_IDS } from "../appearance";
import {
  EditorImageSchema,
  GalleryImageSchema,
  ImageVariantIdSchema,
  MediaIdSchema,
  maxGalleryImages,
} from "../media";
import { PageDocumentSchema } from "./page-document";

const workingVersion = z.number().int().min(0).max(2_147_483_646);

export const RevisionInputSchema = z.strictObject({
  expectedVersion: workingVersion,
  title: z.string().trim().min(1).max(300),
  slug: ContentSlugSchema,
  excerpt: SerializedRichContentSchema.pipe(z.string().max(10_000)),
  content: SerializedRichContentSchema,
  layout: ContentLayoutSchema,
  pageDocument: PageDocumentSchema.nullable(),
});

export const RevisionActionSchema = z.strictObject({
  expectedVersion: workingVersion,
  revisionId: z.string().min(1).max(64),
  action: z.enum(["restore", "publish", "unpublish"]),
});

/** What publishing a Homepage revision removed because those references are no longer public. */
export const HomepagePublicationNoticeSchema = z.strictObject({
  removedReferences: z.number().int().min(0),
  baseFellBack: z.boolean(),
});
export type HomepagePublicationNotice = z.infer<
  typeof HomepagePublicationNoticeSchema
>;

/** The revision action response is the page with the Homepage notice; null for other pages and actions. */
export const RevisionActionResponseSchema = z.object({
  homepagePublication: HomepagePublicationNoticeSchema.nullable(),
});

export const RevisionSnapshotSchema = z.object({
  title: z.string(),
  slug: z.string(),
  content: z.string(),
  excerpt: z.string().nullable(),
  layout: ContentLayoutSchema,
  pageDocument: z.string().nullable(),
});
export const RevisionRecordSchema = RevisionSnapshotSchema.extend({
  id: z.string(),
  workingVersion: z.number().int(),
  createdAt: z.string(),
  authorName: z.string().nullable().optional(),
});
// Names only: the preview renders what a reader sees, never internal identifiers.
const previewTaxonomySchema = z.strictObject({
  type: z.enum(["TAG", "CATEGORY"]),
  slug: z.string().max(200),
  name: z.string().max(300),
});

const previewSnapshotSchema = RevisionSnapshotSchema.extend({
  publishedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  listingTagSlug: ContentSlugSchema.nullable().optional(),
  author: z
    .strictObject({ name: z.string().max(200) })
    .nullable()
    .optional(),
  taxonomies: z.array(previewTaxonomySchema).max(200).optional(),
  cover: EditorImageSchema.omit({ filename: true, caption: true })
    .nullable()
    .optional(),
  gallery: z.array(GalleryImageSchema).max(maxGalleryImages).optional(),
});
export const RevisionListSchema = z.object({
  version: z.number().int(),
  current: previewSnapshotSchema.extend({ updatedAt: z.string() }),
  revisions: z.array(RevisionRecordSchema),
});

// Preview carries content only: no credentials, persistence commands or navigation.
export const LivePreviewMessageSchema = z.strictObject({
  type: z.literal("nextpress:preview"),
  kind: z.enum(["pages", "posts"]).default("pages"),
  session: z.string().uuid(),
  snapshot: previewSnapshotSchema,
  // Home page drafts only: the composition resolved by the admin for one template. The preview
  // uses it only when the template matches the one it renders.
  homepageTemplate: z.enum(WEBSITE_TEMPLATE_IDS).optional(),
  homepage: PublicHomepageSchema.optional(),
});

export type LivePreviewSnapshot = z.infer<
  typeof LivePreviewMessageSchema
>["snapshot"];

export const LivePreviewReadySchema = z.strictObject({
  type: z.literal("nextpress:ready"),
  session: z.string().uuid(),
});

export const PreviewMediaRequestSchema = z.strictObject({
  type: z.literal("nextpress:media-request"),
  session: z.string().uuid(),
  requestId: z.string().uuid(),
  id: MediaIdSchema,
  // GIF derivatives are static first frames; opt-in playback needs the original.
  original: z.literal(true).optional(),
  variant: ImageVariantIdSchema.optional(),
});

export const PreviewMediaResponseSchema = PreviewMediaRequestSchema.extend({
  type: z.literal("nextpress:media-response"),
  bytes: z
    .instanceof(ArrayBuffer)
    .refine((bytes) => bytes.byteLength <= 8_388_608)
    .nullable(),
});
