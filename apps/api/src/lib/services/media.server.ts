import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  documentMime,
  maxMediaUploadBytes,
  maxStoredMediaBytes,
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
  type ContentActor,
} from "@/lib/auth/content-access";

import {
  removeStoredObject,
  logMediaCleanupFailure,
} from "./media-cleanup.server";
import {
  normalizeMediaImage,
  UnsupportedMediaAnimationError,
} from "./media-image.server";
import {
  mediaWriteWhere,
  libraryMetadata,
  isMediaReferenced,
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

type MediaLibraryRow = Prisma.MediaGetPayload<{
  select: typeof libraryMetadata;
}>;

export type StoredMediaFile = {
  bytes: Buffer;
  extension: string;
  mime: string;
};

export type MediaDetails = {
  filename?: string;
  alt?: string | null;
  width?: number;
  height?: number;
  caption?: string;
  folderId?: string | null;
};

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

  const normalized = await normalizeUploadedImage(bytes, parsed.mime);

  if (normalized.data.length > maxStoredMediaBytes) {
    throw new MediaValidationError();
  }

  return storeMedia(
    {
      bytes: normalized.data,
      extension: normalized.extension,
      mime: parsed.mime,
    },
    actor,
    {
      filename: parsed.filename,
      folderId: parsed.folderId,
      alt: parsed.alt,
      width: normalized.width,
      height: normalized.height,
    },
  );
}

/** Decoding is the memory-heavy step, so it runs only while a processing slot is free. */
async function normalizeUploadedImage(
  bytes: Buffer,
  mime: Parameters<typeof normalizeMediaImage>[1],
) {
  if (!acquireImageProcessingSlot()) {
    throw new MediaBusyError();
  }

  try {
    return await normalizeMediaImage(bytes, mime);
  } catch (error) {
    if (error instanceof UnsupportedMediaAnimationError) {
      throw error;
    }

    throw new MediaValidationError();
  } finally {
    releaseImageProcessingSlot();
  }
}

/**
 * Store the object first, then its record. Variants are generated afterwards;
 * their failure is logged and the original record is still returned.
 */
export async function storeMedia(
  file: StoredMediaFile,
  actor: ContentActor,
  details: MediaDetails,
) {
  const key = `${randomUUID()}.${file.extension}`;
  const id = randomUUID();

  await putMediaObject(key, file.bytes);

  const media = await createMediaRecord({
    id,
    key,
    mime: file.mime,
    size: file.bytes.length,
    actorId: actor.id,
    details,
  });

  if (!MediaInputMimeSchema.safeParse(file.mime).success) {
    return media;
  }

  return attachGeneratedVariants(media, { id, key, actorId: actor.id });
}

async function putMediaObject(key: string, bytes: Buffer) {
  try {
    await mediaStorage.put(key, bytes);
  } catch (error) {
    if (error instanceof AggregateError) {
      logMediaCleanupFailure(error);
    }

    throw error;
  }
}

async function createMediaRecord(input: {
  id: string;
  key: string;
  mime: string;
  size: number;
  actorId: string;
  details: MediaDetails;
}): Promise<MediaLibraryRow> {
  const { id, key, mime, details } = input;

  try {
    return await prisma.media.create({
      data: {
        id,
        key,
        url: `/media/${id}`,
        mime,
        filename: details.filename,
        title: null,
        originalMime: mime,
        size: input.size,
        alt: details.alt,
        width: details.width,
        height: details.height,
        caption: details.caption,
        uploadedById: input.actorId,
        folderId: details.folderId ?? null,
      },
      select: libraryMetadata,
    });
  } catch (error) {
    return recoverCreatedMedia(id, key, error);
  }
}

/** A lost database response can still mean the row committed; otherwise the stored object is removed. */
async function recoverCreatedMedia(
  id: string,
  key: string,
  createError: unknown,
): Promise<MediaLibraryRow> {
  let committed: MediaLibraryRow | null;

  try {
    committed = await prisma.media.findUnique({
      where: { id },
      select: libraryMetadata,
    });

    if (!committed) {
      await removeStoredObject(key);
    }
  } catch (lookupError) {
    logMediaCleanupFailure(lookupError);

    throw createError;
  }

  if (!committed) {
    throw createError;
  }

  return committed;
}

async function attachGeneratedVariants(
  media: MediaLibraryRow,
  input: { id: string; key: string; actorId: string },
) {
  try {
    const result = await generateMediaVariants(input.id);

    if (result.status !== "complete") {
      logVariantFailure(input, {
        resultStatus: result.status,
        failedCount: result.items.filter((item) => item.status === "failed")
          .length,
      });
    }
  } catch {
    logVariantFailure(input, { resultStatus: "unexpected_error" });
  }

  try {
    const [withVariants] = await attachVariantDescriptors([
      { ...media, key: input.key },
    ]);

    return withVariants &&
      "variants" in withVariants &&
      withVariants.variants.length
      ? withVariants
      : media;
  } catch {
    logVariantFailure(input, { resultStatus: "metadata_unavailable" });

    return media;
  }
}

function logVariantFailure(
  input: { id: string; actorId: string },
  fields: { resultStatus: string; failedCount?: number },
) {
  writeServerLog("api", "media.variants_generation_failed", {
    ...apiLogContext(),
    actorId: input.actorId,
    targetId: input.id,
    ...fields,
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
      logMediaCleanupFailure(error);
    }
  }

  if (deleted.key) {
    await removeStoredObject(deleted.key);
  }
}
