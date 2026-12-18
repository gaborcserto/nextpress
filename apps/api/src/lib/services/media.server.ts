import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  documentMime,
  imageVariantConfig,
  maxMediaUploadBytes,
  maxStoredMediaBytes,
  ImageVariantIdSchema,
  MediaInputMimeSchema,
  MediaUploadSchema,
} from "@nextpress/shared/media";
import { writeServerLog } from "@nextpress/shared/server-logging";
import { randomUUID } from "node:crypto";

import { apiLogContext } from "@/lib/api/request-log-context.server";
import {
  contentWriteWhere,
  ContentForbiddenError,
  ContentNotFoundError,
  isEditor,
  type ContentActor,
} from "@/lib/auth/content-access";
import { publicPublicationWhere } from "@/lib/public/eligibility";

import {
  normalizeMediaImage,
  UnsupportedMediaAnimationError,
} from "./media-image.server";
import {
  mediaWriteWhere,
  libraryMetadata,
  isMediaReferenced,
  isPdfPublic,
  hasRichMediaReference,
  hasPageDocumentReference,
  richMediaCandidates,
} from "./media-library.server";
import {
  acquireImageProcessingSlot,
  releaseImageProcessingSlot,
} from "./media-processing-capacity.server";
import { derivativeStorage, mediaStorage } from "./media-storage.server";
import { attachVariantDescriptors } from "./media-variant-descriptors.server";
import { generateMediaVariants } from "./media-variant-lifecycle.server";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

const metadata = {
  id: true,
  url: true,
  alt: true,
  mime: true,
  width: true,
  height: true,
} as const;
export class MediaValidationError extends Error {}
export class MediaReferencedError extends Error {}
export class MediaBusyError extends Error {}

function missingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function cleanup(key: string) {
  try {
    await mediaStorage.remove(key);
  } catch (error) {
    if (!missingFile(error)) {
      logCleanupFailure(error);
    }
  }
}

function logCleanupFailure(error?: unknown) {
  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;

  writeServerLog("api", "media.cleanup_failed", {
    ...apiLogContext(),
    operation: "media",
    errorClass: code ?? (error instanceof Error ? error.name : undefined),
  });
}

async function hasPublicMediaReference(id: string) {
  const published = await prisma.page.findMany({
    where: {
      ...publicPublicationWhere(new Date()),
      OR: [
        { coverId: id },
        {
          type: "PAGE",
          layout: "GALLERY",
          gallery: { some: { mediaId: id } },
        },
        ...richMediaCandidates(id, "image"),
      ],
    },
    select: {
      coverId: true,
      type: true,
      layout: true,
      gallery: { where: { mediaId: id }, select: { mediaId: true }, take: 1 },
      pageDocument: true,
      content: true,
      excerpt: true,
    },
  });

  return published.some((page) => {
    if (
      page.coverId === id ||
      (page.type === "PAGE" && page.layout === "GALLERY" && page.gallery.length)
    ) {
      return true;
    }

    return (
      hasPageDocumentReference(page.pageDocument, id, "image") ||
      hasRichMediaReference(page.content, id, "image") ||
      hasRichMediaReference(page.excerpt, id, "image")
    );
  });
}

export async function listMedia(actor: ContentActor) {
  contentWriteWhere(actor);

  const items = await prisma.media.findMany({
    where: { ...mediaWriteWhere(actor), mime: { not: documentMime } },
    select: { ...metadata, key: true },
    take: 100,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  return attachVariantDescriptors(items);
}

export async function uploadMedia(input: unknown, actor: ContentActor) {
  contentWriteWhere(actor);
  const parsed = MediaUploadSchema.parse(input);

  if (
    parsed.folderId &&
    !(await prisma.mediaFolder.findUnique({
      where: { id: parsed.folderId },
      select: { id: true },
    }))
  ) {
    throw new MediaValidationError();
  }

  const bytes = Buffer.from(parsed.data, "base64");

  if (
    bytes.length > maxMediaUploadBytes ||
    (parsed.filename && /[\\/\p{Cc}\p{Cf}]/u.test(parsed.filename)) ||
    parsed.filename === "." ||
    parsed.filename === ".."
  ) {
    throw new MediaValidationError();
  }

  let normalized: Awaited<ReturnType<typeof normalizeMediaImage>>;

  if (!acquireImageProcessingSlot()) {
    throw new MediaBusyError();
  }

  try {
    normalized = await normalizeMediaImage(bytes, parsed.mime);
  } catch (error) {
    if (error instanceof UnsupportedMediaAnimationError) {
      throw error;
    }

    throw new MediaValidationError();
  } finally {
    releaseImageProcessingSlot();
  }

  if (normalized.data.length > maxStoredMediaBytes) {
    throw new MediaValidationError();
  }

  return storeMedia(normalized.data, normalized.extension, parsed.mime, actor, {
    filename: parsed.filename,
    folderId: parsed.folderId,
    alt: parsed.alt,
    width: normalized.width,
    height: normalized.height,
  });
}

export async function storeMedia(
  bytes: Buffer,
  extension: string,
  mime: string,
  actor: ContentActor,
  details: {
    filename?: string;
    alt?: string | null;
    width?: number;
    height?: number;
    caption?: string;
    folderId?: string | null;
  },
) {
  const key = `${randomUUID()}.${extension}`;
  const id = randomUUID();

  try {
    await mediaStorage.put(key, bytes);
  } catch (error) {
    if (error instanceof AggregateError) {
      logCleanupFailure(error);
    }

    throw error;
  }

  let media:
    | Prisma.MediaGetPayload<{ select: typeof libraryMetadata }>
    | undefined;

  try {
    media = await prisma.media.create({
      data: {
        id,
        key,
        url: `/media/${id}`,
        mime,
        filename: details.filename,
        title: null,
        originalMime: mime,
        size: bytes.length,
        alt: details.alt,
        width: details.width,
        height: details.height,
        caption: details.caption,
        uploadedById: actor.id,
        folderId: details.folderId ?? null,
      },
      select: libraryMetadata,
    });
  } catch (error) {
    // A lost database response can still mean the row committed.
    try {
      const committed = await prisma.media.findUnique({
        where: { id },
        select: libraryMetadata,
      });

      if (committed) {
        media = committed;
      } else {
        await cleanup(key);
      }
    } catch (lookupError) {
      logCleanupFailure(lookupError);

      throw error;
    }

    if (media === undefined) {
      throw error;
    }
  }

  if (MediaInputMimeSchema.safeParse(mime).success) {
    try {
      const result = await generateMediaVariants(id);

      if (result.status !== "complete") {
        writeServerLog("api", "media.variants_generation_failed", {
          ...apiLogContext(),
          actorId: actor.id,
          targetId: id,
          resultStatus: result.status,
          failedCount: result.items.filter((item) => item.status === "failed")
            .length,
        });
      }
    } catch {
      writeServerLog("api", "media.variants_generation_failed", {
        ...apiLogContext(),
        actorId: actor.id,
        targetId: id,
        resultStatus: "unexpected_error",
      });
    }

    try {
      const [withVariants] = await attachVariantDescriptors([
        { ...media, key },
      ]);

      return withVariants &&
        "variants" in withVariants &&
        withVariants.variants.length
        ? withVariants
        : media;
    } catch {
      writeServerLog("api", "media.variants_generation_failed", {
        ...apiLogContext(),
        actorId: actor.id,
        targetId: id,
        resultStatus: "metadata_unavailable",
      });
    }
  }

  return media;
}

export async function serveMedia(id: string, actor?: ContentActor) {
  const media = await prisma.media.findUnique({ where: { id } });

  if (
    !media?.key ||
    (media.mime !== documentMime &&
      !MediaInputMimeSchema.safeParse(media.mime).success)
  ) {
    throw new ContentNotFoundError();
  }

  const canManage =
    actor &&
    (isEditor(actor) ||
      (actor.role === "AUTHOR" && media.uploadedById === actor.id));

  if (media.mime === documentMime) {
    if (!canManage && !(await isPdfPublic(id))) {
      throw new ContentNotFoundError();
    }

    const filename = encodeURIComponent(
      media.filename ?? "document.pdf",
    ).replace(
      /['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16)}`,
    );

    try {
      const body = await mediaStorage.stream(media.key);

      return new Response(body, {
        headers: {
          "Content-Type": documentMime,
          "Content-Disposition": `attachment; filename="document.pdf"; filename*=UTF-8''${filename}`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
          "Content-Security-Policy": "sandbox; default-src 'none'",
          ...(media.size === null
            ? {}
            : { "Content-Length": String(media.size) }),
        },
      });
    } catch (error) {
      if (missingFile(error)) {
        throw new ContentNotFoundError();
      }

      throw error;
    }
  }

  if (!canManage) {
    if (!(await hasPublicMediaReference(id))) {
      throw new ContentNotFoundError();
    }
  }

  let bytes: Buffer;

  try {
    bytes = await mediaStorage.read(media.key);
  } catch (error) {
    if (missingFile(error)) {
      throw new ContentNotFoundError();
    }

    throw error;
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": media.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}

export async function serveMediaVariant(
  id: string,
  variant: string,
  actor?: ContentActor,
) {
  const parsedVariant = ImageVariantIdSchema.safeParse(variant);

  if (!parsedVariant.success) {
    throw new ContentNotFoundError();
  }

  const media = await prisma.media.findUnique({
    where: { id },
    select: {
      key: true,
      mime: true,
      uploadedById: true,
      width: true,
      height: true,
      size: true,
    },
  });

  const canManage =
    actor &&
    (isEditor(actor) ||
      (actor.role === "AUTHOR" && media?.uploadedById === actor.id));

  if (
    !media?.key ||
    !MediaInputMimeSchema.safeParse(media.mime).success ||
    (!canManage && !(await hasPublicMediaReference(id)))
  ) {
    throw new ContentNotFoundError();
  }

  const metadata = await prisma.mediaVariant.findUnique({
    where: {
      mediaId_variant_version: {
        mediaId: id,
        variant: parsedVariant.data,
        version: imageVariantConfig.version,
      },
    },
  });

  if (
    !metadata &&
    parsedVariant.data === "thumbnail" &&
    media.width !== null &&
    media.height !== null &&
    Math.max(media.width, media.height) <= 160 &&
    media.size !== null &&
    media.size <= 262_144
  ) {
    let canonical: Buffer | null;

    try {
      canonical = await mediaStorage.readBounded(media.key, 262_144);
    } catch (error) {
      if (missingFile(error)) {
        throw new ContentNotFoundError();
      }

      throw error;
    }

    if (!canonical || canonical.byteLength !== media.size) {
      throw new ContentNotFoundError();
    }

    return new Response(new Uint8Array(canonical), {
      headers: {
        "Content-Type": media.mime,
        "Content-Length": String(media.size),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
      },
    });
  }

  if (
    !metadata ||
    metadata.sourceKey !== media.key ||
    metadata.mime !== "image/webp" ||
    metadata.format !== "webp" ||
    metadata.size < 1 ||
    metadata.size > maxStoredMediaBytes
  ) {
    throw new ContentNotFoundError();
  }

  let bytes: Buffer | null;

  try {
    bytes = await derivativeStorage.readBounded(
      metadata.key,
      maxStoredMediaBytes,
    );
  } catch (error) {
    if (missingFile(error)) {
      throw new ContentNotFoundError();
    }

    throw error;
  }

  if (!bytes || bytes.byteLength !== metadata.size) {
    throw new ContentNotFoundError();
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": metadata.mime,
      "Content-Length": String(metadata.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}

export async function deleteMedia(id: string, actor: ContentActor) {
  const scope = mediaWriteWhere(actor);

  // Shared with revision writes so reference checks and deletion cannot race.
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;
    // Serialize with the source check and derivative insert in the lifecycle.
    await tx.$executeRaw`SELECT id FROM "Media" WHERE id = ${id} FOR UPDATE`;
    const media = await tx.media.findUnique({ where: { id } });

    if (!media) {
      throw new ContentNotFoundError();
    }

    if (scope.uploadedById && media.uploadedById !== scope.uploadedById) {
      throw new ContentForbiddenError();
    }

    if (await isMediaReferenced(id, tx)) {
      throw new MediaReferencedError();
    }

    const sharedKey =
      media.key &&
      (await tx.media.count({
        where: { key: media.key, id: { not: id } },
      }));

    const variants = await tx.mediaVariant.findMany({
      where: { mediaId: id },
      select: { key: true },
    });
    await tx.mediaVariantLease.deleteMany({ where: { mediaId: id } });
    await tx.mediaVariant.deleteMany({ where: { mediaId: id } });
    await tx.media.delete({ where: { id } });

    return { key: sharedKey ? null : media.key, variants };
  });

  for (const variant of deleted.variants) {
    try {
      await derivativeStorage.remove(variant.key);
    } catch (error) {
      logCleanupFailure(error);
    }
  }

  if (deleted.key) {
    await cleanup(deleted.key);
  }
}
