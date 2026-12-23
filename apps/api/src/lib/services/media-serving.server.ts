import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  documentMime,
  imageVariantConfig,
  maxStoredMediaBytes,
  ImageVariantIdSchema,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";

import {
  ContentNotFoundError,
  isEditor,
  type ContentActor,
} from "@/lib/auth/content-access";
import { publicPublicationWhere } from "@/lib/public/eligibility";

import { isMissingFile } from "./media-cleanup.server";
import {
  hasPageDocumentReference,
  hasRichMediaReference,
  isPdfPublic,
  richMediaCandidates,
} from "./media-library.server";
import { derivativeStorage, mediaStorage } from "./media-storage.server";

/** Thumbnails of small originals are served from the original bytes, so the bound is the largest such original. */
const canonicalThumbnailMaxBytes = 262_144;

export async function serveMedia(id: string, actor?: ContentActor) {
  const media = await prisma.media.findUnique({ where: { id } });

  if (
    !media?.key ||
    (media.mime !== documentMime &&
      !MediaInputMimeSchema.safeParse(media.mime).success)
  ) {
    throw new ContentNotFoundError();
  }

  const canManage = canManageMedia(media.uploadedById, actor);

  if (media.mime === documentMime) {
    if (!canManage && !(await isPdfPublic(id))) {
      throw new ContentNotFoundError();
    }

    return serveDocument(media.key, media.filename, media.size);
  }

  if (!canManage && !(await hasPublicMediaReference(id))) {
    throw new ContentNotFoundError();
  }

  return serveOriginal(media.key, media.mime);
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

  const canManage = canManageMedia(media?.uploadedById, actor);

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
    media.size <= canonicalThumbnailMaxBytes
  ) {
    return serveCanonicalThumbnail(media.key, media.mime, media.size);
  }

  return serveDerivative(servableDerivative(metadata, media.key));
}

function canManageMedia(
  uploadedById: string | null | undefined,
  actor?: ContentActor,
) {
  return Boolean(
    actor &&
    (isEditor(actor) || (actor.role === "AUTHOR" && uploadedById === actor.id)),
  );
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

async function serveDocument(
  key: string,
  filename: string | null,
  size: number | null,
) {
  const encodedName = encodeURIComponent(filename ?? "document.pdf").replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16)}`,
  );

  try {
    const body = await mediaStorage.stream(key);

    return new Response(body, {
      headers: {
        "Content-Type": documentMime,
        "Content-Disposition": `attachment; filename="document.pdf"; filename*=UTF-8''${encodedName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "sandbox; default-src 'none'",
        ...(size === null ? {} : { "Content-Length": String(size) }),
      },
    });
  } catch (error) {
    if (isMissingFile(error)) {
      throw new ContentNotFoundError();
    }

    throw error;
  }
}

async function serveOriginal(key: string, mime: string) {
  let bytes: Buffer;

  try {
    bytes = await mediaStorage.read(key);
  } catch (error) {
    if (isMissingFile(error)) {
      throw new ContentNotFoundError();
    }

    throw error;
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}

async function serveCanonicalThumbnail(
  key: string,
  mime: string,
  size: number,
) {
  let canonical: Buffer | null;

  try {
    canonical = await mediaStorage.readBounded(key, canonicalThumbnailMaxBytes);
  } catch (error) {
    if (isMissingFile(error)) {
      throw new ContentNotFoundError();
    }

    throw error;
  }

  if (!canonical || canonical.byteLength !== size) {
    throw new ContentNotFoundError();
  }

  return new Response(new Uint8Array(canonical), {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}

/** A stored derivative is served only when it was generated from the media's current original. */
function servableDerivative<
  T extends {
    sourceKey: string;
    mime: string;
    format: string;
    size: number;
    key: string;
  },
>(metadata: T | null, sourceKey: string): T {
  if (
    !metadata ||
    metadata.sourceKey !== sourceKey ||
    metadata.mime !== "image/webp" ||
    metadata.format !== "webp" ||
    metadata.size < 1 ||
    metadata.size > maxStoredMediaBytes
  ) {
    throw new ContentNotFoundError();
  }

  return metadata;
}

async function serveDerivative(metadata: {
  key: string;
  mime: string;
  size: number;
}) {
  let bytes: Buffer | null;

  try {
    bytes = await derivativeStorage.readBounded(
      metadata.key,
      maxStoredMediaBytes,
    );
  } catch (error) {
    if (isMissingFile(error)) {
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
