import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  readRichContent,
  richContentDocumentIds,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { documentMime } from "@nextpress/shared/media";
import {
  pageDocumentIds,
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import {
  contentWriteWhere,
  ContentNotFoundError,
  isEditor,
  type ContentActor,
} from "@/lib/auth/content-access";
import { publicPublicationWhere } from "@/lib/public/eligibility";
import { escapeListSearch } from "@/lib/validation/list-query";

import { attachVariantDescriptors } from "./media-variant-descriptors.server";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type {
  AssetKind,
  MediaBrowse,
  MediaEdit,
} from "@nextpress/shared/media";

export const libraryMetadata = {
  id: true,
  url: true,
  alt: true,
  mime: true,
  width: true,
  height: true,
  filename: true,
  originalMime: true,
  size: true,
  caption: true,
  description: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function mediaWriteWhere(actor: ContentActor) {
  contentWriteWhere(actor);

  return isEditor(actor) ? {} : { uploadedById: actor.id };
}

export async function browseMedia(
  query: MediaBrowse,
  actor: ContentActor,
  kind: AssetKind = "image",
) {
  const { page, q, sort, direction, mime } = query;
  const pageSize = 24;
  const where: Prisma.MediaWhereInput = {
    ...mediaWriteWhere(actor),
    ...(kind === "image" && { mime: { not: documentMime } }),
    ...(kind === "document" && { mime: documentMime }),
  };

  if (mime) {
    where.AND = [
      { OR: [{ originalMime: mime }, { originalMime: null, mime }] },
    ];
  }

  if (q) {
    const search = {
      contains: escapeListSearch(q),
      mode: "insensitive",
    } as const;
    where.OR = [
      { filename: search },
      { alt: search },
      { caption: search },
      { description: search },
    ];
  }

  const order: Prisma.MediaOrderByWithRelationInput =
    sort === "createdAt"
      ? { createdAt: direction }
      : { [sort]: { sort: direction, nulls: "last" } };

  const items = await prisma.media.findMany({
    where,
    orderBy: [order, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize + 1,
    select: { ...libraryMetadata, key: true },
  });

  const pageItems = await attachVariantDescriptors(items.slice(0, pageSize));

  return { items: pageItems, hasMore: items.length > pageSize };
}

export async function isMediaReferenced(
  id: string,
  db: Prisma.TransactionClient,
) {
  const [pages, retainedMedia] = await Promise.all([
    db.page.count({
      where: {
        OR: [{ coverId: id }, { gallery: { some: { mediaId: id } } }],
      },
    }),
    db.media.count({
      where: {
        id,
        OR: [
          { back_ContentRevisionMedia_target: { some: {} } },
          { privateWorkingReferences: { some: {} } },
        ],
      },
    }),
  ]);

  if (pages || retainedMedia) {
    return true;
  }

  const query = {
    where: { OR: richMediaCandidates(id, "retention") },
    select: { content: true, excerpt: true, pageDocument: true },
  };
  const [current, historical] = await Promise.all([
    db.page.findMany(query),
    db.pageRevision.findMany(query),
  ]);

  const legacyReference = [...current, ...historical].some(
    ({ content, excerpt, pageDocument }) =>
      hasPageDocumentReference(pageDocument, id, "retention") ||
      hasRichMediaReference(content, id, "retention") ||
      hasRichMediaReference(excerpt, id, "retention"),
  );

  if (legacyReference) {
    return true;
  }

  // Older immutable snapshots did not index references inside rich-text blocks.
  const retainedDocuments = await db.$queryRaw<{ document: string }[]>`
    SELECT document
    FROM (
      SELECT aggregate #>> '{snapshot,fields,pageDocument}' AS document
      FROM "NPWorkingRevision"
      UNION ALL
      SELECT aggregate #>> '{fields,pageDocument}' AS document
      FROM "ContentRevision"
    ) AS snapshots
    WHERE strpos(document, ${id}) > 0 OR strpos(document, '/media/') > 0
  `;

  return retainedDocuments.some(({ document }) =>
    hasPageDocumentReference(document, id, "retention"),
  );
}

export function richMediaCandidates(
  id: string,
  purpose: "image" | "retention",
) {
  const values = [id, "\\u"];

  if (purpose !== "image") {
    values.push("/media/", "\\/");
  }

  return values
    .map(escapeListSearch)
    .flatMap((contains) => [
      { content: { contains } },
      { excerpt: { contains } },
      { pageDocument: { contains } },
    ]);
}

function mayReferenceUnreadableMedia(value: string | null, id: string) {
  if (!value) {
    return false;
  }

  const decoded = value
    .replace(/\\u([\da-f]{4})/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    )
    .replace(/%([\da-f]{2})/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    );

  return value.includes(id) || decoded.includes(id);
}

export function hasRichMediaReference(
  value: string | null,
  id: string,
  purpose: "image" | "retention",
) {
  try {
    const rich = readRichContent(value);

    return (
      richContentMediaIds(rich).includes(id) ||
      (purpose === "retention" && richContentDocumentIds(rich).includes(id))
    );
  } catch {
    // Keep possible references in unreadable historical data available for repair.
    return purpose === "retention" && mayReferenceUnreadableMedia(value, id);
  }
}

export function hasPageDocumentReference(
  value: string | null,
  id: string,
  purpose: "image" | "document" | "retention",
) {
  if (!value) {
    return false;
  }

  try {
    const parsed = readPageDocument(value);

    if (parsed.supported) {
      return (
        (purpose !== "document" &&
          pageMediaIds(parsed.document, {
            includeRichTextImages: purpose === "retention",
          }).includes(id)) ||
        (purpose !== "image" &&
          pageDocumentIds(parsed.document, {
            includeRichTextLinks: purpose === "retention",
          }).includes(id))
      );
    }
  } catch {
    // Oversized legacy documents are unreadable as well.
  }

  return purpose === "retention" && mayReferenceUnreadableMedia(value, id);
}

export async function isPdfPublic(id: string) {
  const candidates = await prisma.page.findMany({
    where: {
      ...publicPublicationWhere(new Date()),
      OR: [
        { pageDocument: { contains: escapeListSearch(id) } },
        { pageDocument: { contains: escapeListSearch("\\u") } },
      ],
    },
    select: { pageDocument: true },
  });

  return candidates.some(({ pageDocument }) =>
    hasPageDocumentReference(pageDocument, id, "document"),
  );
}

export async function mediaDetails(id: string, actor: ContentActor) {
  const item = await prisma.media.findUnique({
    where: { id, ...mediaWriteWhere(actor) },
    select: { ...libraryMetadata, key: true, uploadedById: true },
  });

  if (!item) {
    throw new ContentNotFoundError();
  }

  const [withVariants] = await attachVariantDescriptors([item]);

  if (!withVariants) {
    throw new ContentNotFoundError();
  }

  const { uploadedById, ...metadata } = withVariants;
  const [inUse, publiclyAvailable] = await Promise.all([
    isEditor(actor) ? isMediaReferenced(id, prisma) : null,
    item.mime === documentMime ? isPdfPublic(id) : undefined,
  ]);

  return {
    ...metadata,
    inUse,
    ...(item.mime === documentMime ? { uploadedById, publiclyAvailable } : {}),
  };
}

export async function editMedia(
  id: string,
  changes: MediaEdit,
  actor: ContentActor,
) {
  try {
    return await prisma.media.update({
      where: { id, ...mediaWriteWhere(actor) },
      data: {
        alt: changes.alt,
        caption: changes.caption || null,
        description: changes.description || null,
      },
      select: libraryMetadata,
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2025") {
      throw new ContentNotFoundError();
    }

    throw error;
  }
}
