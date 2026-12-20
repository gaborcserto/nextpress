import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  readingMinutesFromContent,
  richContentDocumentIds,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { documentMime } from "@nextpress/shared/media";
import {
  pageDocumentIds,
  pageMediaIds,
  readPageDocument,
  serializePageDocument,
} from "@nextpress/shared/page-document";
import {
  RevisionActionSchema,
  RevisionInputSchema,
} from "@nextpress/shared/revisions";

import {
  contentWriteWhere,
  ContentNotFoundError,
  type ContentActor,
} from "@/lib/auth/content-access";
import { resolvePublicationDate } from "@/lib/publication";
import { editorGallerySelect, editorImageSelect } from "@/lib/repos/pageRepo";
import { PublicationFieldsSchema } from "@/lib/validation/page";

import { homepageCompositionJson } from "./homepage-composition.server";
import { recordPageRevision } from "./page-revisions.server";

export class RevisionConflictError extends Error {}

export async function listRevisions(pageId: string, actor: ContentActor) {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...contentWriteWhere(actor) },
    select: {
      workingVersion: true,
      title: true,
      slug: true,
      content: true,
      excerpt: true,
      layout: true,
      pageDocument: true,
      publishedAt: true,
      updatedAt: true,
      cover: { select: editorImageSelect },
      gallery: editorGallerySelect,
      listingTaxonomy: { select: { slug: true, type: true } },
      author: { select: { name: true } },
      taxonomies: {
        select: {
          taxonomy: { select: { type: true, slug: true, name: true } },
        },
      },
    },
  });

  if (!page) {
    throw new ContentNotFoundError();
  }

  // Chronological, newest first: every revision is appended with its own timestamp.
  const revisions = await prisma.pageRevision.findMany({
    where: { pageId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
    include: { author: { select: { name: true } } },
  });

  const { listingTaxonomy, gallery, author, taxonomies, ...current } = page;

  return {
    version: page.workingVersion,
    current: {
      ...current,
      gallery: gallery
        .filter(({ media }) => media.url === `/media/${media.id}`)
        .slice(0, 48)
        .map(({ media: { id, alt, width, height, caption, url } }) => ({
          id,
          alt,
          width,
          height,
          caption,
          url,
        })),
      listingTagSlug:
        listingTaxonomy?.type === "TAG" ? listingTaxonomy.slug : null,
      author: author?.name ? { name: author.name } : null,
      taxonomies: taxonomies.map(({ taxonomy }) => taxonomy),
    },
    revisions: revisions.map(({ author, ...revision }) => ({
      ...revision,
      authorName: author?.name ?? null,
    })),
  };
}

export async function saveRevision(
  pageId: string,
  input: unknown,
  actor: ContentActor,
) {
  const parsed = RevisionInputSchema.parse(input);
  const scope = contentWriteWhere(actor);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;
    const current = await tx.page.findFirst({
      where: { id: pageId, ...scope },
      // Working copies keep the label the page already has; this form does not edit labels.
      select: {
        updatedAt: true,
        editorialLabel: true,
        homepageComposition: true,
      },
    });

    if (!current) {
      throw new ContentNotFoundError();
    }

    const mediaIds = [
      ...(parsed.pageDocument ? pageMediaIds(parsed.pageDocument) : []),
      ...richContentMediaIds(parsed.content),
      ...richContentMediaIds(parsed.excerpt),
    ];
    const uniqueMediaIds = [...new Set(mediaIds)];

    const mediaCount = await tx.media.count({
      where: {
        id: { in: uniqueMediaIds },
        mime: { not: documentMime },
        ...(actor.role === "AUTHOR" ? { uploadedById: actor.id } : {}),
      },
    });

    if (mediaCount !== uniqueMediaIds.length) {
      throw new ContentNotFoundError();
    }

    const documentIds = parsed.pageDocument
      ? pageDocumentIds(parsed.pageDocument)
      : [];
    documentIds.push(
      ...richContentDocumentIds(parsed.content),
      ...richContentDocumentIds(parsed.excerpt),
    );
    const uniqueDocumentIds = [...new Set(documentIds)];

    if (uniqueDocumentIds.length) {
      const documentCount = await tx.media.count({
        where: {
          id: { in: uniqueDocumentIds },
          mime: documentMime,
          ...(actor.role === "AUTHOR" ? { uploadedById: actor.id } : {}),
        },
      });

      if (documentCount !== uniqueDocumentIds.length) {
        throw new ContentNotFoundError();
      }
    }

    const changed = await tx.page.updateMany({
      where: { id: pageId, ...scope, workingVersion: parsed.expectedVersion },
      data: { workingVersion: { increment: 1 }, updatedAt: current.updatedAt },
    });

    if (!changed.count) {
      throw new RevisionConflictError();
    }

    // An unchanged manual save adds no revision; the latest one already holds this content.
    const recorded = await recordPageRevision(tx, {
      pageId,
      actorId: actor.id,
      fields: {
        title: parsed.title,
        slug: parsed.slug,
        excerpt: parsed.excerpt,
        content: parsed.content,
        layout: parsed.layout,
        editorialLabel: current.editorialLabel,
        homepageComposition: current.homepageComposition,
        pageDocument: parsed.pageDocument
          ? serializePageDocument(parsed.pageDocument)
          : null,
      },
      status: "DRAFT",
      publishedAt: null,
      workingVersion: parsed.expectedVersion + 1,
      note: null,
    });

    return (
      recorded ??
      tx.pageRevision.findFirstOrThrow({
        where: { pageId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
    );
  });
}

export async function revisionAction(
  pageId: string,
  input: unknown,
  actor: ContentActor,
) {
  const parsed = RevisionActionSchema.parse(input);
  const scope = contentWriteWhere(actor);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;
    const current = await tx.page.findFirst({
      where: { id: pageId, ...scope },
      select: { updatedAt: true, status: true, publishedAt: true },
    });

    if (!current) {
      throw new ContentNotFoundError();
    }

    const revision = await tx.pageRevision.findFirst({
      where: { id: parsed.revisionId, pageId },
    });

    if (!revision) {
      throw new ContentNotFoundError();
    }

    if (
      revision.pageDocument &&
      !readPageDocument(revision.pageDocument).supported
    ) {
      throw new RevisionConflictError();
    }

    if (parsed.action === "publish") {
      PublicationFieldsSchema.parse(revision);
    }

    const changed = await tx.page.updateMany({
      where: { id: pageId, ...scope, workingVersion: parsed.expectedVersion },
      data: { workingVersion: { increment: 1 }, updatedAt: current.updatedAt },
    });

    if (!changed.count) {
      throw new RevisionConflictError();
    }

    const snapshot = {
      title: revision.title,
      slug: revision.slug,
      excerpt: revision.excerpt,
      editorialLabel: revision.editorialLabel,
      homepageComposition: homepageCompositionJson(
        revision.homepageComposition,
      ),
      content: revision.content,
      layout: revision.layout,
      pageDocument: revision.pageDocument,
    };

    if (parsed.action === "restore") {
      const restored = await tx.pageRevision.create({
        data: {
          ...snapshot,
          pageId,
          authorId: actor.id,
          workingVersion: parsed.expectedVersion + 1,
          status: "DRAFT",
          publishedAt: null,
          note: `Restored from ${revision.id}`,
        },
      });

      return {
        result: restored,
        audit: {
          action: parsed.action,
          targetId: restored.pageId,
          revisionId: restored.id,
        },
      };
    }

    const page = await tx.page.update({
      where: { id: pageId },
      data:
        parsed.action === "unpublish"
          ? { status: "DRAFT" }
          : {
              ...snapshot,
              readingMinutes: readingMinutesFromContent(snapshot.content),
              status: "PUBLISHED",
              publishedAt: resolvePublicationDate(current, {
                status: "PUBLISHED",
              }),
            },
    });

    // Publishing and unpublishing are history events in the same transaction as the change.
    await recordPageRevision(tx, {
      pageId,
      actorId: actor.id,
      fields: {
        title: page.title,
        slug: page.slug,
        excerpt: page.excerpt,
        content: page.content,
        layout: page.layout,
        editorialLabel: page.editorialLabel,
        homepageComposition: page.homepageComposition,
        pageDocument: page.pageDocument,
      },
      status: page.status,
      publishedAt: page.publishedAt,
      workingVersion: page.workingVersion,
      note: parsed.action,
    });

    return {
      result: page,
      audit: {
        action: parsed.action,
        targetId: page.id,
        sourceRevisionId: revision.id,
      },
    };
  });
}

export async function previewRevision(
  pageId: string,
  revisionId: string,
  actor: ContentActor,
) {
  await listRevisions(pageId, actor);
  const revision = await prisma.pageRevision.findFirst({
    where: { id: revisionId, pageId },
  });

  if (!revision) {
    throw new ContentNotFoundError();
  }

  return revision;
}
