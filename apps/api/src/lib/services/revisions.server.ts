import "server-only";

import { Prisma } from "@nextpress/db/generated/prisma/client";
import { prisma } from "@nextpress/db/src/client";
import {
  protectedHomepageStatusConflict,
  protectedSystemPageConflict,
} from "@nextpress/shared/api-contracts";
import {
  pageLayouts,
  readingMinutesFromContent,
  richContentDocumentIds,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { readHomepageSettings } from "@nextpress/shared/homepage-settings";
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
import {
  editorGallerySelect,
  editorImageSelect,
} from "@/lib/repos/page-queries";
import { PublicationFieldsSchema } from "@/lib/validation/page";

import { PageConflictError } from "./content.shared";
import {
  homepageCompositionJson,
  publicHomepageComposition,
} from "./homepage-composition.server";
import {
  currentTaxonomies,
  recordedTaxonomies,
  recordPageRevision,
  restoreRecordedTaxonomies,
  revisionFieldsOf,
  type PageRevisionFields,
} from "./page-revisions.server";

import type { PageRevision } from "@nextpress/db/generated/prisma/client";
import type { z } from "zod";

export class RevisionConflictError extends Error {}

type RevisionInput = z.infer<typeof RevisionInputSchema>;

const revisionPageSelect = {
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
} satisfies Prisma.PageSelect;

const currentPageStateSelect = {
  updatedAt: true,
  status: true,
  publishedAt: true,
  layout: true,
} satisfies Prisma.PageSelect;

type RevisionPage = Prisma.PageGetPayload<{
  select: typeof revisionPageSelect;
}>;

type CurrentPageState = Prisma.PageGetPayload<{
  select: typeof currentPageStateSelect;
}>;

export async function listRevisions(pageId: string, actor: ContentActor) {
  const page = await prisma.page.findFirst({
    where: { id: pageId, ...contentWriteWhere(actor) },
    select: revisionPageSelect,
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

  return {
    version: page.workingVersion,
    current: currentRevisionView(page),
    revisions: revisions.map(({ author, ...revision }) => ({
      ...revision,
      authorName: author?.name ?? null,
    })),
  };
}

function currentRevisionView(page: RevisionPage) {
  const { listingTaxonomy, gallery, author, taxonomies, ...current } = page;

  return {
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

    await assertRevisionMediaWritable(tx, parsed, actor);

    await advanceWorkingVersion(tx, {
      pageId,
      actor,
      expectedVersion: parsed.expectedVersion,
      updatedAt: current.updatedAt,
    });

    // An unchanged manual save adds no revision; the latest one already holds this content.
    const recorded = await recordPageRevision(tx, {
      pageId,
      actorId: actor.id,
      fields: {
        ...workingCopyFields(parsed, current),
        taxonomies: await currentTaxonomies(tx, pageId),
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

function workingCopyFields(
  input: RevisionInput,
  current: Pick<PageRevision, "editorialLabel" | "homepageComposition">,
): Omit<PageRevisionFields, "taxonomies"> {
  return {
    title: input.title,
    slug: input.slug,
    excerpt: input.excerpt,
    content: input.content,
    layout: input.layout,
    editorialLabel: current.editorialLabel,
    homepageComposition: current.homepageComposition,
    pageDocument: input.pageDocument
      ? serializePageDocument(input.pageDocument)
      : null,
  };
}

/** Advance the working version only while the caller still holds the version it read. */
async function advanceWorkingVersion(
  tx: Prisma.TransactionClient,
  input: {
    pageId: string;
    actor: ContentActor;
    expectedVersion: number;
    updatedAt: Date;
  },
) {
  const changed = await tx.page.updateMany({
    where: {
      id: input.pageId,
      ...contentWriteWhere(input.actor),
      workingVersion: input.expectedVersion,
    },
    data: {
      workingVersion: { increment: 1 },
      updatedAt: input.updatedAt,
    },
  });

  if (!changed.count) {
    throw new RevisionConflictError();
  }
}

/**
 * Every image and document a working copy embeds must exist and be writable by
 * the actor. A missing or foreign reference reads as not found.
 */
async function assertRevisionMediaWritable(
  tx: Prisma.TransactionClient,
  input: RevisionInput,
  actor: ContentActor,
) {
  const mediaIds = uniqueIds([
    ...(input.pageDocument ? pageMediaIds(input.pageDocument) : []),
    ...richContentMediaIds(input.content),
    ...richContentMediaIds(input.excerpt),
  ]);

  const mediaCount = await tx.media.count({
    where: {
      id: { in: mediaIds },
      mime: { not: documentMime },
      ...(actor.role === "AUTHOR" ? { uploadedById: actor.id } : {}),
    },
  });

  if (mediaCount !== mediaIds.length) {
    throw new ContentNotFoundError();
  }

  const documentIds = uniqueIds([
    ...(input.pageDocument ? pageDocumentIds(input.pageDocument) : []),
    ...richContentDocumentIds(input.content),
    ...richContentDocumentIds(input.excerpt),
  ]);

  if (!documentIds.length) {
    return;
  }

  const documentCount = await tx.media.count({
    where: {
      id: { in: documentIds },
      mime: documentMime,
      ...(actor.role === "AUTHOR" ? { uploadedById: actor.id } : {}),
    },
  });

  if (documentCount !== documentIds.length) {
    throw new ContentNotFoundError();
  }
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
      select: currentPageStateSelect,
    });

    if (!current) {
      throw new ContentNotFoundError();
    }

    const revision = await loadActionRevision(
      tx,
      pageId,
      parsed.revisionId,
      parsed.action,
    );
    assertHomepageRevisionAction(
      current.layout,
      parsed.action,
      revision.layout,
    );

    await advanceWorkingVersion(tx, {
      pageId,
      actor,
      expectedVersion: parsed.expectedVersion,
      updatedAt: current.updatedAt,
    });

    if (parsed.action === "restore") {
      return restoreRevisionCopy(tx, {
        pageId,
        revision,
        expectedVersion: parsed.expectedVersion,
        actorId: actor.id,
      });
    }

    return applyRevisionState(tx, {
      pageId,
      action: parsed.action,
      current,
      revision,
      actorId: actor.id,
    });
  });
}

/** The Homepage stays published and keeps its page type, whichever revision an action applies. */
function assertHomepageRevisionAction(
  currentLayout: string,
  action: "restore" | "publish" | "unpublish",
  revisionLayout: string,
) {
  if (currentLayout !== pageLayouts.home) {
    if (revisionLayout === pageLayouts.home) {
      throw new PageConflictError(
        "The Homepage is created during installation and cannot be assigned to another page.",
        protectedSystemPageConflict,
      );
    }

    return;
  }

  if (action === "restore") {
    return;
  }

  if (action === "unpublish") {
    throw new PageConflictError(
      "The Homepage cannot be moved to draft.",
      protectedHomepageStatusConflict,
    );
  }

  if (revisionLayout !== pageLayouts.home) {
    throw new PageConflictError(
      "The Homepage cannot change its page type.",
      protectedSystemPageConflict,
    );
  }
}

/** The revision an action applies to must exist and remain publishable in its stored form. */
async function loadActionRevision(
  tx: Prisma.TransactionClient,
  pageId: string,
  revisionId: string,
  action: "restore" | "publish" | "unpublish",
) {
  const revision = await tx.pageRevision.findFirst({
    where: { id: revisionId, pageId },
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

  if (action === "publish") {
    PublicationFieldsSchema.parse(revision);
  }

  return revision;
}

/** Restoring copies a past revision into a new draft revision; the live page is untouched. */
async function restoreRevisionCopy(
  tx: Prisma.TransactionClient,
  input: {
    pageId: string;
    revision: PageRevision;
    expectedVersion: number;
    actorId: string;
  },
) {
  const restored = await tx.pageRevision.create({
    data: {
      ...revisionSnapshot(input.revision),
      // A copy keeps what the source recorded; a source without a record stays without one.
      taxonomies: input.revision.taxonomies ?? Prisma.DbNull,
      pageId: input.pageId,
      authorId: input.actorId,
      workingVersion: input.expectedVersion + 1,
      status: "DRAFT",
      publishedAt: null,
      note: `Restored from ${input.revision.id}`,
    },
  });

  return {
    result: restored,
    homepagePublication: null,
    audit: {
      action: "restore" as const,
      targetId: restored.pageId,
      revisionId: restored.id,
    },
  };
}

async function applyRevisionState(
  tx: Prisma.TransactionClient,
  input: {
    pageId: string;
    action: "publish" | "unpublish";
    current: CurrentPageState;
    revision: PageRevision;
    actorId: string;
  },
) {
  const { snapshot, homepagePublication } = await publishableSnapshot(
    tx,
    input,
  );

  const page = await tx.page.update({
    where: { id: input.pageId },
    data:
      input.action === "unpublish"
        ? { status: "DRAFT" }
        : {
            ...snapshot,
            readingMinutes: readingMinutesFromContent(snapshot.content),
            status: "PUBLISHED",
            publishedAt: resolvePublicationDate(input.current, {
              status: "PUBLISHED",
            }),
          },
  });

  // Publishing a revision applies the assignments it recorded; unpublishing leaves them as they are.
  if (input.action === "publish") {
    await restoreRecordedTaxonomies(
      tx,
      input.pageId,
      recordedTaxonomies(input.revision.taxonomies),
    );
  }

  // Publishing and unpublishing are history events in the same transaction as the change.
  await recordPageRevision(tx, {
    pageId: input.pageId,
    actorId: input.actorId,
    fields: revisionFieldsOf(page, await currentTaxonomies(tx, input.pageId)),
    status: page.status,
    publishedAt: page.publishedAt,
    workingVersion: page.workingVersion,
    note: input.action,
  });

  return {
    result: page,
    homepagePublication,
    audit: {
      action: input.action,
      targetId: page.id,
      sourceRevisionId: input.revision.id,
    },
  };
}

/**
 * A published Homepage keeps only the references that are still public, so a revision cannot put
 * a missing or unpublished story, category or base page on the live homepage.
 */
async function publishableSnapshot(
  tx: Prisma.TransactionClient,
  input: { action: "publish" | "unpublish"; revision: PageRevision },
) {
  const snapshot = revisionSnapshot(input.revision);

  if (
    input.action !== "publish" ||
    input.revision.layout !== pageLayouts.home
  ) {
    return { snapshot, homepagePublication: null };
  }

  const { composition, homepagePublication } = await publicHomepageComposition(
    tx,
    readHomepageSettings(input.revision.homepageComposition),
    new Date(),
  );

  return {
    snapshot: {
      ...snapshot,
      homepageComposition: homepageCompositionJson(composition),
    },
    homepagePublication,
  };
}

function revisionSnapshot(revision: PageRevision) {
  return {
    title: revision.title,
    slug: revision.slug,
    excerpt: revision.excerpt,
    editorialLabel: revision.editorialLabel,
    homepageComposition: homepageCompositionJson(revision.homepageComposition),
    content: revision.content,
    layout: revision.layout,
    pageDocument: revision.pageDocument,
  };
}

function uniqueIds(ids: string[]) {
  return [...new Set(ids)];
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
