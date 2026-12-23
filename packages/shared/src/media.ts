import { z } from "zod";

export const imageVariantConfig = {
  version: 1,
  fit: "inside",
  withoutEnlargement: true,
  omitRedundant: true,
  gifFrame: "first",
  presets: {
    thumbnail: 160,
    small: 320,
    medium: 640,
    large: 1280,
    xl: 1920,
  },
} as const;

export const ImageVariantIdSchema = z.enum([
  "thumbnail",
  "small",
  "medium",
  "large",
  "xl",
]);
export type ImageVariantId = z.infer<typeof ImageVariantIdSchema>;

// Only completed, accessible derivatives belong in this descriptor.
export const ImageVariantSchema = z.object({
  id: ImageVariantIdSchema,
  version: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mime: z.string().regex(/^image\/[a-z0-9.+-]+$/),
  size: z.number().int().positive(),
  url: z
    .string()
    .regex(
      /^\/(?:api\/)?media\/[a-zA-Z0-9_-]{1,128}\/variants\/(thumbnail|small|medium|large|xl)$/,
    ),
});
export type ImageVariant = z.infer<typeof ImageVariantSchema>;

/*
 * Consumer contract: descriptors list only completed derivatives of the
 * current source, so a missing preset is normal (originals at or below the
 * preset, media awaiting variant generation). Consumers choose from the descriptors and
 * fall back to the canonical image; they never request an unlisted preset.
 */

/** The smallest variant whose longest edge covers `edge` pixels, if any. */
export function selectImageVariant(
  variants: readonly ImageVariant[] | undefined,
  edge: number,
) {
  let selected: ImageVariant | undefined;

  for (const variant of variants ?? []) {
    const longest = Math.max(variant.width, variant.height);

    if (
      longest >= edge &&
      (!selected || longest < Math.max(selected.width, selected.height))
    ) {
      selected = variant;
    }
  }

  return selected;
}

/**
 * Sources for a full-viewport image viewer. Hosts pass the canonical URL of
 * their authorized delivery path; derivatives are addressed beneath it, so
 * Admin and Public Web share this policy without sharing URLs. The canonical
 * image joins `srcset` only when it is wider than every derivative, since
 * derivatives are never enlarged.
 */
export function imageViewerSources(
  image: { width?: number | null; variants?: readonly ImageVariant[] },
  canonicalUrl: string,
) {
  const variantUrl = (id: ImageVariantId) => `${canonicalUrl}/variants/${id}`;
  const preview = selectImageVariant(
    image.variants,
    imageVariantConfig.presets.thumbnail,
  );
  const display = selectImageVariant(
    image.variants,
    imageVariantConfig.presets.large,
  );
  const candidates = [...(image.variants ?? [])]
    .sort((first, second) => first.width - second.width)
    .map(({ id, width }) => `${variantUrl(id)} ${width}w`);
  const widest = image.variants?.reduce(
    (width, variant) => Math.max(width, variant.width),
    0,
  );

  if (candidates.length && image.width && widest && image.width > widest) {
    candidates.push(`${canonicalUrl} ${image.width}w`);
  }

  return {
    src: display ? variantUrl(display.id) : canonicalUrl,
    srcSet: candidates.length ? candidates.join(", ") : undefined,
    previewSrc: preview ? variantUrl(preview.id) : undefined,
  };
}

export const MediaMetadataSchema = z.object({
  id: z.string(),
  url: z.string(),
  alt: z.string().nullable(),
  mime: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  variants: z.array(ImageVariantSchema).optional(),
});

export const MediaIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const maxGalleryImages = 48;
export const GalleryIdsSchema = z
  .array(MediaIdSchema)
  .max(maxGalleryImages)
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate gallery images",
  );
export const EditorImageSchema = z.object({
  id: MediaIdSchema,
  url: z.string(),
  mime: z.string().optional(),
  alt: z.string().nullable().optional(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  filename: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  variants: z.array(ImageVariantSchema).optional(),
});
export type EditorImage = z.infer<typeof EditorImageSchema>;
export const GalleryImageSchema = EditorImageSchema.omit({
  filename: true,
  mime: true,
}).extend({
  gif: z.literal(true).optional(),
  url: z.string().regex(/^\/media\/[a-zA-Z0-9_-]{1,128}$/),
});
export type GalleryImage = z.infer<typeof GalleryImageSchema>;
export const MediaInputMimeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
]);
export type MediaInputMime = z.infer<typeof MediaInputMimeSchema>;
export const documentMime = "application/pdf";
export const maxDocumentUploadBytes = 10 * 1024 * 1024;
export const maxStoredMediaBytes = 8_388_608;
export const maxMediaUploadBytes = 2_097_152;
// Base64 can expand the decoded limit by at most 4/3; metadata allows 3,020
// UTF-8 bytes (alt 500 chars, filename 255 chars), plus JSON framing.
export const maxImageUploadRequestBytes = 2_800_000;

const plainText = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .refine(
      (value) => !value.includes("\0"),
      "Text must not contain null characters",
    );

export const MediaEditSchema = z.strictObject({
  title: plainText(500).nullable(),
  alt: plainText(500).nullable(),
  caption: plainText(500).nullable(),
  description: plainText(2000).nullable(),
});

export const MediaAssetSchema = MediaMetadataSchema.extend({
  title: z.string().nullable().optional(),
  filename: z.string().nullable(),
  folderId: z.string().cuid().nullable().optional(),
  originalMime: z.string().nullable(),
  size: z.number().int().nullable(),
  caption: z.string().nullable(),
  description: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().nullable(),
});

export const MediaDetailsSchema = MediaAssetSchema.extend({
  folderName: z.string().nullable().optional(),
  references: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        type: z.enum(["PAGE", "POST"]),
        status: z.enum(["DRAFT", "PUBLISHED"]),
        uses: z.array(z.enum(["cover", "gallery", "content", "structured"])),
      }),
    )
    .optional(),
  referencesMayBeIncomplete: z.boolean().optional(),
  inUse: z.boolean().nullable(),
  uploadedById: z.string().nullable().optional(),
  publiclyAvailable: z.boolean().optional(),
});

export const MediaBrowseSchema = z.strictObject({
  q: plainText(100).optional(),
  mime: MediaInputMimeSchema.optional(),
  sort: z
    .enum(["createdAt", "updatedAt", "filename", "size"])
    .default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  folderId: z.string().cuid().nullable().optional(),
});

export const AssetKindSchema = z.enum(["all", "image", "document"]);
export type AssetKind = z.infer<typeof AssetKindSchema>;
export const MediaLibraryBrowseSchema = MediaBrowseSchema.extend({
  kind: AssetKindSchema.default("image"),
});

export const MediaFolderSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1).max(100),
  parentId: z.string().cuid().nullable(),
  childCount: z.number().int().nonnegative(),
  mediaCount: z.number().int().nonnegative(),
});

export const MediaFolderPageSchema = z.object({
  items: z.array(MediaFolderSchema),
  nextCursor: z.string().cuid().nullable(),
});
export const MediaFolderPathSchema = z.array(
  MediaFolderSchema.pick({ id: true, name: true, parentId: true }),
);
export const MediaFolderBrowseSchema = z.strictObject({
  parentId: z.string().cuid().nullable().optional(),
  cursor: z.string().cuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});
export const MediaFolderMutationSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => !/[\\/\p{Cc}\p{Cf}]/u.test(value)),
  parentId: z.string().cuid().nullable().optional(),
});
export const MediaMoveSchema = z.strictObject({
  ids: z.array(MediaIdSchema).min(1).max(100),
  folderId: z.string().cuid().nullable(),
});

export const DocumentBrowseSchema = MediaBrowseSchema.omit({ mime: true });

export const DocumentFilenameSchema = z
  .string()
  .trim()
  .min(5)
  .max(255)
  .refine(
    (value) =>
      value.toLowerCase().endsWith(".pdf") &&
      !/[<>:"/\\|?*\p{Cc}\p{Cf}\p{Cs}]/u.test(value),
  );

export const MediaCollectionSchema = z.object({
  items: z.array(MediaAssetSchema),
  hasMore: z.boolean(),
});

export type MediaAsset = z.infer<typeof MediaAssetSchema>;
export type MediaDetails = z.infer<typeof MediaDetailsSchema>;
export type MediaBrowse = z.infer<typeof MediaBrowseSchema>;
export type MediaEdit = z.infer<typeof MediaEditSchema>;

export const MediaUploadSchema = z.strictObject({
  data: z
    .string()
    .min(4)
    .max(2_800_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  mime: MediaInputMimeSchema,
  alt: MediaEditSchema.shape.alt,
  filename: z.string().trim().min(1).max(255).optional(),
  folderId: z.string().cuid().nullable().optional(),
});
