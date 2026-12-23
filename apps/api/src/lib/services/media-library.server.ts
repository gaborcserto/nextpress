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
  title: true,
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
  folderId: true,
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
  const { page, q, sort, direction, mime, folderId } = query;
  const pageSize = 24;
  const where: Prisma.MediaWhereInput = {
    ...mediaWriteWhere(actor),
    ...(kind === "image" && { mime: { not: documentMime } }),
    ...(kind === "document" && { mime: documentMime }),
    folderId: folderId ?? null,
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
      { title: search },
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
  return (
    (await hasDirectReference(id, db)) ||
    (await hasLegacyRichReference(id, db)) ||
    (await hasRetainedDocumentSnapshot(id, db))
  );
}

/** Pages that point at the media directly, and retained revisions or working copies that keep it. */
async function hasDirectReference(id: string, db: Prisma.TransactionClient) {
  const pages = await db.page.count({
    where: {
      OR: [{ coverId: id }, { gallery: { some: { mediaId: id } } }],
    },
  });

  const retainedMedia = await db.media.count({
    where: {
      id,
      OR: [
        { back_ContentRevisionMedia_target: { some: {} } },
        { privateWorkingReferences: { some: {} } },
      ],
    },
  });

  return pages > 0 || retainedMedia > 0;
}

async function hasLegacyRichReference(
  id: string,
  db: Prisma.TransactionClient,
) {
  const query = {
    where: { OR: richMediaCandidates(id, "retention") },
    select: { content: true, excerpt: true, pageDocument: true },
  };
  const current = await db.page.findMany(query);
  const historical = await db.pageRevision.findMany(query);

  return [...current, ...historical].some(
    ({ content, excerpt, pageDocument }) =>
      hasPageDocumentReference(pageDocument, id, "retention") ||
      hasRichMediaReference(content, id, "retention") ||
      hasRichMediaReference(excerpt, id, "retention"),
  );
}

// Older immutable snapshots did not index references inside rich-text blocks.
async function hasRetainedDocumentSnapshot(
  id: string,
  db: Prisma.TransactionClient,
) {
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
    select: {
      ...libraryMetadata,
      key: true,
      uploadedById: true,
      folder: { select: { name: true } },
    },
  });

  if (!item) {
    throw new ContentNotFoundError();
  }

  const [withVariants] = await attachVariantDescriptors([item]);

  if (!withVariants) {
    throw new ContentNotFoundError();
  }

  const { uploadedById, folder, ...metadata } = withVariants;
  const inUse = isEditor(actor) ? await isMediaReferenced(id, prisma) : null;
  const publiclyAvailable =
    item.mime === documentMime ? await isPdfPublic(id) : undefined;
  const references = isEditor(actor) ? await currentMediaReferences(id) : null;

  return {
    ...metadata,
    folderName: folder?.name ?? null,
    inUse,
    ...(references && {
      references: references.items,
      referencesMayBeIncomplete: references.mayBeIncomplete,
    }),
    ...(item.mime === documentMime ? { uploadedById, publiclyAvailable } : {}),
  };
}

async function currentMediaReferences(id: string) {
  const candidates = await prisma.page.findMany({
    where: {
      OR: [
        { coverId: id },
        { gallery: { some: { mediaId: id } } },
        ...richMediaCandidates(id, "retention"),
      ],
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 101,
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      coverId: true,
      gallery: { where: { mediaId: id }, select: { mediaId: true }, take: 1 },
      content: true,
      excerpt: true,
      pageDocument: true,
    },
  });

  const items = candidates.slice(0, 100).flatMap((page) => {
    const uses = referenceUses(page, id);

    return uses.length
      ? [
          {
            id: page.id,
            title: page.title,
            type: page.type,
            status: page.status,
            uses,
          },
        ]
      : [];
  });

  return { items, mayBeIncomplete: candidates.length > 100 };
}

function referenceUses(
  page: {
    coverId: string | null;
    gallery: unknown[];
    content: string;
    excerpt: string | null;
    pageDocument: string | null;
  },
  id: string,
) {
  const uses = new Set<"cover" | "gallery" | "content" | "structured">();

  if (page.coverId === id) {
    uses.add("cover");
  }

  if (page.gallery.length) {
    uses.add("gallery");
  }

  if (
    hasRichMediaReference(page.content, id, "retention") ||
    hasRichMediaReference(page.excerpt, id, "retention")
  ) {
    uses.add("content");
  }

  if (hasPageDocumentReference(page.pageDocument, id, "retention")) {
    uses.add("structured");
  }

  return [...uses];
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
        title: changes.title || null,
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
