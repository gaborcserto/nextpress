import {
  richContentDocumentIds,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { documentMime } from "@nextpress/shared/media";
import {
  pageDocumentIds,
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import { isEditor, type ContentActor } from "@/lib/auth/content-access";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

import type { PageUpdateInput } from "@/lib/validation";

export class MediaSelectionError extends Error {}

type MediaSelection = Pick<
  PageUpdateInput,
  "coverId" | "galleryIds" | "pageDocument" | "content" | "excerpt"
>;

/**
 * Check that every media item a save references exists, is the expected kind
 * (image or document) and is writable by the actor. Runs inside the save
 * transaction, under an advisory lock that serializes media deletion.
 */
export async function validateMediaSelection(
  tx: Prisma.TransactionClient,
  selection: MediaSelection,
  actor: ContentActor,
  pageId?: string,
) {
  const { coverId, galleryIds, pageDocument } = selection;

  const rich = richContentReferences(selection);

  if (
    !coverId &&
    !galleryIds?.length &&
    !pageDocument &&
    !rich.images.length &&
    !rich.documents.length
  ) {
    return;
  }

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;

  const existing = await storedPageDocumentReferences(
    tx,
    selection,
    actor,
    pageId,
  );

  const imageIds = uniqueIds([
    ...(coverId ? [coverId] : []),
    ...(galleryIds ?? []),
    ...(pageDocument
      ? pageMediaIds(pageDocument).filter((id) => !existing.mediaIds.has(id))
      : []),
    ...rich.images,
  ]);
  const documentIds = uniqueIds([
    ...(pageDocument
      ? pageDocumentIds(pageDocument).filter(
          (id) => !existing.documentIds.has(id),
        )
      : []),
    ...rich.documents,
  ]);

  if (documentIds.length) {
    await assertDocumentsWritable(tx, documentIds, actor);
  }

  if (imageIds.length) {
    await assertImagesWritable(tx, imageIds, actor, pageId);
  }
}

function richContentReferences({ content, excerpt }: MediaSelection) {
  return {
    images: [
      ...richContentMediaIds(content ?? null),
      ...richContentMediaIds(excerpt ?? null),
    ],
    documents: [
      ...richContentDocumentIds(content ?? null),
      ...richContentDocumentIds(excerpt ?? null),
    ],
  };
}

async function assertDocumentsWritable(
  tx: Prisma.TransactionClient,
  ids: string[],
  actor: ContentActor,
) {
  const count = await tx.media.count({
    where: {
      id: { in: ids },
      mime: documentMime,
      ...(isEditor(actor) ? {} : { uploadedById: actor.id }),
    },
  });

  if (count !== ids.length) {
    throw new MediaSelectionError();
  }
}

async function assertImagesWritable(
  tx: Prisma.TransactionClient,
  ids: string[],
  actor: ContentActor,
  pageId?: string,
) {
  const count = await tx.media.count({
    where: {
      id: { in: ids },
      mime: { not: documentMime },
      ...imageOwnershipWhere(actor, pageId),
    },
  });

  if (count !== ids.length) {
    throw new MediaSelectionError();
  }
}

/** Replace the page gallery with the given media, in order. */
export async function createPageGallery(
  tx: Prisma.TransactionClient,
  pageId: string,
  ids?: string[],
) {
  if (ids?.length) {
    await tx.pageMedia.createMany({
      data: ids.map((mediaId, sort) => ({ pageId, mediaId, sort })),
    });
  }
}

/**
 * Media already embedded in the author's stored document is not a new
 * reference, so authors may keep it without owning the upload. Editors
 * never need this exemption.
 */
async function storedPageDocumentReferences(
  tx: Prisma.TransactionClient,
  selection: MediaSelection,
  actor: ContentActor,
  pageId?: string,
) {
  const references = {
    mediaIds: new Set<string>(),
    documentIds: new Set<string>(),
  };

  if (isEditor(actor) || !pageId || !selection.pageDocument) {
    return references;
  }

  const current = await tx.page.findUnique({
    where: { id: pageId, authorId: actor.id },
    select: { pageDocument: true },
  });

  const document = current?.pageDocument
    ? readPageDocument(current.pageDocument)
    : null;

  if (document?.supported) {
    for (const id of pageDocumentIds(document.document)) {
      references.documentIds.add(id);
    }

    for (const id of pageMediaIds(document.document)) {
      references.mediaIds.add(id);
    }
  }

  return references;
}

function imageOwnershipWhere(
  actor: ContentActor,
  pageId?: string,
): Prisma.MediaWhereInput {
  if (isEditor(actor)) {
    return {};
  }

  return {
    OR: [
      { uploadedById: actor.id },
      ...(pageId
        ? [
            { Page: { some: { id: pageId, authorId: actor.id } } },
            {
              PageMedia: {
                some: { page: { id: pageId, authorId: actor.id } },
              },
            },
          ]
        : []),
    ],
  };
}

function uniqueIds(ids: string[]) {
  return [...new Set(ids)];
}
