import { prisma } from "@nextpress/db/src/client";
import {
  ContentLayoutSchema,
  pageLayouts,
  resolvePageType,
} from "@nextpress/shared/content";
import { slugify } from "@nextpress/shared/slugify";

import { contentReadWhere, type ContentActor } from "@/lib/auth/content-access";
import {
  editorialPublicationState,
  editorialPublicationWhere,
} from "@/lib/publication";
import { escapeListSearch } from "@/lib/validation/list-query";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type {
  PageListFiltersSchema,
  PostListFiltersSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export type PageTypeLiteral = "PAGE" | "POST";

export type ContentListFilters = z.infer<typeof PageListFiltersSchema> &
  z.infer<typeof PostListFiltersSchema>;

/**
 * The Homepage is edited on its own screen, so the ordinary Pages list, its counts,
 * search and filters never include it. Posts are unaffected.
 */
export function administrativeListScope(
  type: PageTypeLiteral,
): Prisma.PageWhereInput {
  return type === "PAGE" ? { layout: { not: pageLayouts.home } } : {};
}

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
    ...administrativeListScope(opts.type),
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

export async function listPages(
  skip: number,
  take: number,
  opts?: {
    type?: PageTypeLiteral;
    actor?: ContentActor | null;
    filters?: ContentListFilters;
  },
) {
  const filters = opts?.filters ?? {};
  const { sort = "updatedAt", direction = "desc" } = filters;
  const now = new Date();
  const conditions = pageListConditions(filters, now);

  const type = opts?.type ?? "PAGE";
  const where: Prisma.PageWhereInput = {
    type,
    ...administrativeListScope(type),
    ...contentReadWhere(opts?.actor, now),
    ...(conditions.length && { AND: conditions }),
  };
  const order = pageListOrder(sort, direction);

  const [items, total] = await findPageListPage(where, order, skip, take);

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

/** Read one page of list rows and the matching total under a single snapshot. */
function findPageListPage(
  where: Prisma.PageWhereInput,
  order: Prisma.PageOrderByWithRelationInput,
  skip: number,
  take: number,
) {
  return prisma.$transaction(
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
}

function pageListConditions(
  filters: ContentListFilters,
  now: Date,
): Prisma.PageWhereInput[] {
  const { q, status, pageType, tag, category, authorId } = filters;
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

  if (authorId) {
    conditions.push({ authorId });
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

  return conditions;
}

function pageListOrder(
  sort: NonNullable<ContentListFilters["sort"]>,
  direction: NonNullable<ContentListFilters["direction"]>,
): Prisma.PageOrderByWithRelationInput {
  if (sort === "publishedAt") {
    return { publishedAt: { sort: direction, nulls: "last" } };
  }

  if (sort === "author") {
    return { author: { name: direction } };
  }

  return { [sort]: direction };
}
