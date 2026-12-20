import { prisma } from "@nextpress/db/src/client";
import {
  ContentLayoutSchema,
  resolvePageType,
  richContentMediaIds,
  readingMinutesFromContent,
  richContentDocumentIds,
  pageLayouts,
} from "@nextpress/shared/content";
import { documentMime } from "@nextpress/shared/media";
import {
  pageDocumentIds,
  pageMediaIds,
  readPageDocument,
  serializePageDocument,
} from "@nextpress/shared/page-document";
import { slugify } from "@nextpress/shared/slugify";

import {
  contentReadWhere,
  contentWriteWhere,
  isEditor,
  type ContentActor,
} from "@/lib/auth/content-access";
import { ContentVersionConflictError } from "@/lib/content-conflicts";
import {
  editorialPublicationState,
  editorialPublicationWhere,
  resolvePublicationDate,
} from "@/lib/publication";
import { PageConflictError } from "@/lib/services/content.shared";
import {
  homepageCompositionJson,
  homepageCompositionReferencesMissing,
} from "@/lib/services/homepage-composition.server";
import {
  recordPageRevision,
  type PageRevisionFields,
} from "@/lib/services/page-revisions.server";
import { escapeListSearch } from "@/lib/validation/list-query";

import { setTagsForPage } from "./tagRepo";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type {
  PageListFiltersSchema,
  PostListFiltersSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

import type { PageCreateInput, PageUpdateInput } from "@/lib/validation";

type PageTypeLiteral = "PAGE" | "POST";

export const editorImageSelect = {
  id: true,
  url: true,
  mime: true,
  alt: true,
  width: true,
  height: true,
  filename: true,
  caption: true,
} satisfies Prisma.MediaSelect;

export const editorGallerySelect = {
  orderBy: [{ sort: "asc" }, { mediaId: "asc" }],
  select: { media: { select: editorImageSelect } },
} satisfies Prisma.Page$galleryArgs;

const editorMediaInclude = {
  cover: { select: editorImageSelect },
  gallery: editorGallerySelect,
} satisfies Prisma.PageInclude;

export class MediaSelectionError extends Error {}

/**
 * Retrieve a page (or post) by ID or slug.
 * Defaults to PAGE unless a type is explicitly provided.
 */
export async function getPageById(
  idOrSlug?: string | null,
  opts?: { type?: PageTypeLiteral; actor?: ContentActor | null },
) {
  const ref = (idOrSlug ?? "").trim();

  if (!ref) {
    return null;
  }

  // When type is not provided, default to PAGE
  const typeFilter = opts?.type ?? "PAGE";

  // 1) Try by ID
  const byId = await prisma.page.findUnique({
    where: { ...contentReadWhere(opts?.actor), id: ref, type: typeFilter },
    include: {
      ...editorMediaInclude,
      author: { select: { name: true } },
      listingTaxonomy: { select: { id: true, name: true, slug: true } },
    },
  });

  if (byId && byId.type === typeFilter) {
    return byId;
  }

  // 2) Fallback: try by slug
  const bySlug = await prisma.page.findUnique({
    where: {
      ...contentReadWhere(opts?.actor),
      slug: slugify(ref),
      type: typeFilter,
    },
    include: {
      ...editorMediaInclude,
      author: { select: { name: true } },
      listingTaxonomy: { select: { id: true, name: true, slug: true } },
    },
  });

  if (bySlug && bySlug.type === typeFilter) {
    return bySlug;
  }

  return null;
}

/**
 * Totals for the list header, scoped like the list itself but ignoring search
 * and status filters so the counts describe the whole collection.
 */
export async function countPagesByState(opts: {
  type: PageTypeLiteral;
  actor?: ContentActor | null;
}) {
  const now = new Date();
  const base: Prisma.PageWhereInput = {
    type: opts.type,
    ...contentReadWhere(opts.actor, now),
  };

  return prisma.$transaction(
    async (tx) => {
      const total = await tx.page.count({ where: base });

      const published = await tx.page.count({
        where: { AND: [base, editorialPublicationWhere("PUBLISHED", now)] },
      });

      const drafts = await tx.page.count({
        where: { AND: [base, { status: "DRAFT" }] },
      });

      const scheduled = await tx.page.count({
        where: { AND: [base, editorialPublicationWhere("SCHEDULED", now)] },
      });

      return { total, published, drafts, scheduled };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export type ContentListFilters = z.infer<typeof PageListFiltersSchema> &
  z.infer<typeof PostListFiltersSchema>;

export async function listPages(
  skip: number,
  take: number,
  opts?: {
    type?: PageTypeLiteral;
    actor?: ContentActor | null;
    filters?: ContentListFilters;
  },
) {
  const {
    q,
    sort = "updatedAt",
    direction = "desc",
    status,
    pageType,
    tag,
    category,
  } = opts?.filters ?? {};
  const now = new Date();
  const access = contentReadWhere(opts?.actor, now);
  const conditions: Prisma.PageWhereInput[] = [];

  if (q) {
    const contains = {
      contains: escapeListSearch(q),
      mode: "insensitive",
    } as const;
    conditions.push({ OR: [{ title: contains }, { slug: contains }] });
  }

  if (status) {
    conditions.push(editorialPublicationWhere(status, now));
  }

  if (pageType) {
    const layouts = ContentLayoutSchema.options.filter(
      (layout) => resolvePageType(layout) === pageType,
    );
    conditions.push({ layout: { in: layouts } });
  }

  if (tag) {
    conditions.push({
      taxonomies: { some: { taxonomy: { type: "TAG", slug: tag } } },
    });
  }

  if (category) {
    conditions.push({
      taxonomies: { some: { taxonomy: { type: "CATEGORY", slug: category } } },
    });
  }

  const where: Prisma.PageWhereInput = {
    type: opts?.type ?? "PAGE",
    ...access,
    ...(conditions.length && { AND: conditions }),
  };
  let order: Prisma.PageOrderByWithRelationInput;

  if (sort === "publishedAt") {
    order = { publishedAt: { sort: direction, nulls: "last" } };
  } else if (sort === "author") {
    order = { author: { name: direction } };
  } else {
    order = { [sort]: direction };
  }

  const [items, total] = await prisma.$transaction(
    async (tx) => {
      const items = await tx.page.findMany({
        where,
        orderBy: [order, { id: "asc" }],
        skip,
        take,
        select: {
          id: true,
          type: true,
          layout: true,
          status: true,
          publishedAt: true,
          slug: true,
          title: true,
          excerpt: true,
          author: { select: { name: true } },
          // Thumbnail for pickers such as the homepage editor; the list never loads article bodies.
          cover: {
            select: {
              id: true,
              url: true,
              alt: true,
              mime: true,
              width: true,
              height: true,
            },
          },
          createdAt: true,
          updatedAt: true,
          workingVersion: true,
        },
      });

      const total = await tx.page.count({ where });

      return [items, total] as const;
    },
    { isolationLevel: "RepeatableRead" },
  );

  return {
    items: items.map(({ author, ...item }) => ({
      ...item,
      authorName: author?.name ?? null,
      publicationState: editorialPublicationState(
        item.status,
        item.publishedAt,
        now,
      ),
    })),
    total,
  };
}

/**
 * Ensure that a given slug is globally unique.
 * This validation applies to both pages and posts.
 */
export async function ensureUniqueSlug(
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
) {
  const cleanSlug = slugify(input.slug);
  await ensureUniqueSlug({ slug: cleanSlug }, db);

  if (input.homepageComposition) {
    if ((input.layout ?? pageLayouts.standard) !== pageLayouts.home) {
      throw new PageConflictError(
        "Homepage composition requires the Home layout",
        "REFERENCE_CONFLICT",
      );
    }

    if (
      await homepageCompositionReferencesMissing(db, input.homepageComposition)
    ) {
      throw new PageConflictError(
        "Homepage composition refers to a missing story or category",
        "REFERENCE_CONFLICT",
      );
    }
  }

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
    fields: revisionFieldsOf(page),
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
  id: string,
  data: PageUpdateInput,
  type: PageTypeLiteral,
  actor: ContentActor,
  db: Prisma.TransactionClient = prisma,
) {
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

  if (next.homepageComposition) {
    // Composition belongs to the Home page; the layout is the value this save will store.
    const layout = next.layout ?? current.layout;

    if (layout !== pageLayouts.home) {
      throw new PageConflictError(
        "Homepage composition requires the Home layout",
        "REFERENCE_CONFLICT",
      );
    }

    if (
      await homepageCompositionReferencesMissing(db, next.homepageComposition)
    ) {
      throw new PageConflictError(
        "Homepage composition refers to a missing story or category",
        "REFERENCE_CONFLICT",
      );
    }
  }

  const publishedAt = resolvePublicationDate(current, next);

  const page = await db.page.update({
    where: {
      id,
      type,
      ...contentWriteWhere(actor),
      workingVersion: expectedVersion,
    },
    data: {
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
    },
  });

  // Direct edits are saved versions too. An edit that changes no revision-managed field adds none.
  await recordPageRevision(db, {
    pageId: id,
    actorId: actor.id,
    fields: revisionFieldsOf(page),
    status: page.status,
    publishedAt: page.publishedAt,
    workingVersion: page.workingVersion,
    note: "UPDATE",
  });

  return page;
}

function revisionFieldsOf(page: {
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  layout: PageRevisionFields["layout"];
  editorialLabel: PageRevisionFields["editorialLabel"];
  homepageComposition: Prisma.JsonValue | null;
  pageDocument: string | null;
}): PageRevisionFields {
  return {
    title: page.title,
    slug: page.slug,
    excerpt: page.excerpt,
    content: page.content,
    layout: page.layout,
    editorialLabel: page.editorialLabel,
    homepageComposition: page.homepageComposition,
    pageDocument: page.pageDocument,
  };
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

/** Persist the content aggregate and TAG links in one transaction. */
export async function createPageWithTags(
  input: PageCreateInput & { authorId: string },
  tagIds: string[],
  actor: ContentActor,
) {
  return prisma.$transaction(async (tx) => {
    await validateMediaSelection(tx, input, actor);
    const page = await createPage(input, tx);
    await setTagsForPage(page.id, tagIds, tx);
    await createGallery(tx, page.id, input.galleryIds);

    return page;
  });
}

export async function updatePageWithTags(
  id: string,
  input: PageUpdateInput,
  type: PageTypeLiteral,
  actor: ContentActor,
  tagIds?: string[],
) {
  try {
    return await prisma.$transaction(async (tx) => {
      await validateMediaSelection(tx, input, actor, id);
      const page = await updatePage(id, input, type, actor, tx);

      if (input.galleryIds !== undefined) {
        await tx.pageMedia.deleteMany({ where: { pageId: id } });
        await createGallery(tx, id, input.galleryIds);
      }

      if (tagIds !== undefined) {
        await setTagsForPage(page.id, tagIds, tx);
      }

      return page;
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      throw new ContentVersionConflictError();
    }

    throw error;
  }
}

async function validateMediaSelection(
  tx: Prisma.TransactionClient,
  selection: Pick<
    PageUpdateInput,
    "coverId" | "galleryIds" | "pageDocument" | "content" | "excerpt"
  >,
  actor: ContentActor,
  pageId?: string,
) {
  const { coverId, galleryIds, pageDocument, content, excerpt } = selection;

  const richImages = [
    ...richContentMediaIds(content ?? null),
    ...richContentMediaIds(excerpt ?? null),
  ];
  const richDocuments = [
    ...richContentDocumentIds(content ?? null),
    ...richContentDocumentIds(excerpt ?? null),
  ];

  if (
    !coverId &&
    !galleryIds?.length &&
    !pageDocument &&
    !richImages.length &&
    !richDocuments.length
  ) {
    return;
  }

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;
  const existing = new Set<string>();
  const existingDocuments = new Set<string>();

  if (!isEditor(actor) && pageId && pageDocument) {
    const current = await tx.page.findUnique({
      where: { id: pageId, authorId: actor.id },
      select: { pageDocument: true },
    });

    const document = current?.pageDocument
      ? readPageDocument(current.pageDocument)
      : null;

    if (document?.supported) {
      for (const id of pageDocumentIds(document.document)) {
        existingDocuments.add(id);
      }

      for (const id of pageMediaIds(document.document)) {
        existing.add(id);
      }
    }
  }

  const documentIds = pageDocument
    ? pageMediaIds(pageDocument).filter((id) => !existing.has(id))
    : [];
  const ids = [
    ...new Set([
      ...(coverId ? [coverId] : []),
      ...(galleryIds ?? []),
      ...documentIds,
      ...richImages,
    ]),
  ];

  const pdfIds = [
    ...new Set([
      ...(pageDocument
        ? pageDocumentIds(pageDocument).filter(
            (id) => !existingDocuments.has(id),
          )
        : []),
      ...richDocuments,
    ]),
  ];

  if (pdfIds.length) {
    const count = await tx.media.count({
      where: {
        id: { in: pdfIds },
        mime: documentMime,
        ...(isEditor(actor) ? {} : { uploadedById: actor.id }),
      },
    });

    if (count !== pdfIds.length) {
      throw new MediaSelectionError();
    }
  }

  if (!ids.length) {
    return;
  }

  const count = await tx.media.count({
    where: {
      id: { in: ids },
      mime: { not: documentMime },
      ...(isEditor(actor)
        ? {}
        : {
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
          }),
    },
  });

  if (count !== ids.length) {
    throw new MediaSelectionError();
  }
}

async function createGallery(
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
