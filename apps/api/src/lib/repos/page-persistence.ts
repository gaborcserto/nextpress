import { prisma } from "@nextpress/db/src/client";
import {
  pageLayouts,
  readingMinutesFromContent,
} from "@nextpress/shared/content";
import { serializePageDocument } from "@nextpress/shared/page-document";
import { slugify } from "@nextpress/shared/slugify";

import {
  contentWriteWhere,
  type ContentActor,
} from "@/lib/auth/content-access";
import { resolvePublicationDate } from "@/lib/publication";
import { PageConflictError } from "@/lib/services/content.shared";
import {
  homepageCompositionJson,
  homepageCompositionReferencesMissing,
  publicHomepageComposition,
} from "@/lib/services/homepage-composition.server";
import {
  recordPageRevision,
  revisionFieldsOf,
  type RevisionTaxonomies,
} from "@/lib/services/page-revisions.server";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";

import type { PageCreateInput, PageUpdateInput } from "@/lib/validation";

import type { PageTypeLiteral } from "./page-queries";

type HomepageComposition = NonNullable<PageUpdateInput["homepageComposition"]>;

/**
 * Ensure that a given slug is globally unique.
 * This validation applies to both pages and posts.
 */
async function ensureUniqueSlug(
  opts: { slug: string; excludeId?: string },
  db: Prisma.TransactionClient = prisma,
) {
  const clean = slugify(opts.slug);

  const exists = await db.page.findFirst({
    where: opts.excludeId
      ? { slug: clean, NOT: { id: opts.excludeId } }
      : { slug: clean },
    select: { id: true },
  });

  if (exists) {
    throw Object.assign(new Error("Slug already exists"), {
      code: "SLUG_CONFLICT" as const,
    });
  }
}

/**
 * Create a new PAGE (default).
 * POST creation can easily extend this with { type: 'POST' }.
 */
export async function createPage(
  input: PageCreateInput & { authorId?: string | null },
  db: Prisma.TransactionClient = prisma,
  taxonomies: RevisionTaxonomies = { tagIds: [], categoryIds: [] },
) {
  const cleanSlug = slugify(input.slug);
  await ensureUniqueSlug({ slug: cleanSlug }, db);

  await assertHomepageComposition(
    db,
    input.layout ?? pageLayouts.standard,
    input.homepageComposition,
  );

  const page = await db.page.create({
    data: {
      type: input.type,
      homepageComposition: homepageCompositionJson(input.homepageComposition),
      status: input.status,
      slug: cleanSlug,
      title: input.title,
      excerpt: input.excerpt ?? null,
      editorialLabel: input.editorialLabel ?? null,
      content: input.content ?? "",
      readingMinutes: readingMinutesFromContent(input.content ?? ""),
      layout: input.layout,
      ...(input.listingTaxonomyId !== undefined
        ? { listingTaxonomyId: input.listingTaxonomyId }
        : {}),
      inHeaderMenu: input.inHeaderMenu,
      inFooterMenu: input.inFooterMenu,
      publishedAt: resolvePublicationDate(null, input),
      authorId: input.authorId ?? null,
      ...(input.coverId !== undefined ? { coverId: input.coverId } : {}),
      ...(input.pageDocument
        ? { pageDocument: serializePageDocument(input.pageDocument) }
        : {}),
    },
  });

  // The first saved version of a page is the first history entry.
  await recordPageRevision(db, {
    pageId: page.id,
    actorId: input.authorId ?? null,
    fields: revisionFieldsOf(page, taxonomies),
    status: page.status,
    publishedAt: page.publishedAt,
    workingVersion: page.workingVersion,
    note: "CREATE",
  });

  return page;
}

/**
 * Update PAGE (or POST) record.
 * If slug is provided, normalize and check for uniqueness.
 */
export async function updatePage(
  target: { id: string; type: PageTypeLiteral; actor: ContentActor },
  data: PageUpdateInput,
  db: Prisma.TransactionClient = prisma,
  taxonomies: RevisionTaxonomies,
) {
  const { id, type, actor } = target;
  const {
    expectedVersion,
    galleryIds: _galleryIds,
    pageDocument,
    ...next
  } = data;

  if (typeof data.slug === "string") {
    next.slug = slugify(data.slug);
    await ensureUniqueSlug({ slug: next.slug, excludeId: id }, db);
  }

  const current = await db.page.findUniqueOrThrow({
    where: { id, type, ...contentWriteWhere(actor) },
    select: { status: true, publishedAt: true, layout: true },
  });

  // Composition belongs to the Home page; the layout is the value this save will store.
  await assertHomepageComposition(
    db,
    next.layout ?? current.layout,
    next.homepageComposition,
  );

  // A saved Homepage is published at once, so it keeps only the references that are still public.
  let homepagePublication: HomepagePublicationNotice | null = null;

  if (
    next.homepageComposition &&
    (next.layout ?? current.layout) === pageLayouts.home
  ) {
    const published = await publicHomepageComposition(
      db,
      next.homepageComposition,
      new Date(),
    );
    next.homepageComposition = published.composition;
    homepagePublication = published.homepagePublication;
  }

  const page = await db.page.update({
    where: {
      id,
      type,
      ...contentWriteWhere(actor),
      workingVersion: expectedVersion,
    },
    data: pageUpdateData(
      next,
      pageDocument,
      resolvePublicationDate(current, next),
    ),
  });

  // Direct edits are saved versions too. An edit that changes no revision-managed field adds none.
  await recordPageRevision(db, {
    pageId: id,
    actorId: actor.id,
    fields: revisionFieldsOf(page, taxonomies),
    status: page.status,
    publishedAt: page.publishedAt,
    workingVersion: page.workingVersion,
    note: "UPDATE",
  });

  return { ...page, homepagePublication };
}

/**
 * Permanently delete a PAGE or POST record.
 * Cascade rules are handled by Prisma relations.
 */
export async function deletePage(
  id: string,
  type: PageTypeLiteral,
  actor: ContentActor,
) {
  await prisma.page.delete({
    where: { id, type, ...contentWriteWhere(actor) },
  });
}

/**
 * Homepage composition is only meaningful on the Home layout and may reference
 * only stories and categories that exist when it is saved. A save without a
 * composition is not checked.
 */
async function assertHomepageComposition(
  db: Prisma.TransactionClient,
  layout: string,
  composition: HomepageComposition | null | undefined,
) {
  if (!composition) {
    return;
  }

  if (layout !== pageLayouts.home) {
    throw new PageConflictError(
      "Homepage composition requires the Home layout",
      "REFERENCE_CONFLICT",
    );
  }

  if (await homepageCompositionReferencesMissing(db, composition)) {
    throw new PageConflictError(
      "Homepage composition refers to a missing story or category",
      "REFERENCE_CONFLICT",
    );
  }
}

/**
 * Columns written by an edit. The version counter advances on every save, and
 * derived reading time and stored document follow their source fields.
 */
function pageUpdateData(
  next: Omit<
    PageUpdateInput,
    "expectedVersion" | "galleryIds" | "pageDocument"
  >,
  pageDocument: PageUpdateInput["pageDocument"],
  publishedAt: ReturnType<typeof resolvePublicationDate>,
): Prisma.PageUncheckedUpdateInput {
  return {
    ...next,
    homepageComposition:
      next.homepageComposition === undefined
        ? undefined
        : homepageCompositionJson(next.homepageComposition),
    ...(next.content !== undefined
      ? { readingMinutes: readingMinutesFromContent(next.content) }
      : {}),
    ...(pageDocument
      ? { pageDocument: serializePageDocument(pageDocument) }
      : {}),
    publishedAt,
    workingVersion: { increment: 1 },
  };
}
