import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import { PublicTaxonomyParamsSchema } from "@nextpress/shared/api-contracts";

import { publicPublicationWhere } from "./eligibility";
import { boundedPagination, getPublishedPosts } from "./public-listings.server";

import type {
  PublicTaxonomyBatchSchema,
  PublicCategoryBatchSchema,
  PublicTagBatchSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export async function getPublishedTaxonomyPosts(
  params: z.infer<typeof PublicTaxonomyParamsSchema>,
  pagination: { limit: number; offset: number },
): Promise<z.infer<typeof PublicTaxonomyBatchSchema> | null> {
  const parsed = PublicTaxonomyParamsSchema.safeParse(params);

  if (!parsed.success) {
    return null;
  }

  const now = new Date();

  const taxonomy = await prisma.taxonomy.findFirst({
    where: { type: parsed.data.type, slug: parsed.data.slug },
    select: { type: true, slug: true, name: true },
  });

  if (!taxonomy) {
    return null;
  }

  const batch = await getPublishedPosts({
    ...pagination,
    taxonomy: parsed.data,
    now,
  });

  return {
    taxonomy: { type: taxonomy.type, slug: taxonomy.slug, name: taxonomy.name },
    ...batch,
  };
}

/**
 * Taxonomy definitions that have at least one published post, ordered by slug. The post count
 * uses the same publication boundary as the listing, so counts match what the public can open.
 */
async function getPublishedTaxonomyDirectory(
  type: "TAG" | "CATEGORY",
  pagination: { limit?: number; offset?: number },
  now = new Date(),
) {
  const page = boundedPagination(pagination);
  const publishedPosts: Prisma.PageWhereInput = {
    type: "POST",
    ...publicPublicationWhere(now),
  };
  const where: Prisma.TaxonomyWhereInput = {
    type,
    pages: { some: { page: publishedPosts } },
  };

  const [rows, total] = await Promise.all([
    prisma.taxonomy.findMany({
      where,
      orderBy: { slug: "asc" },
      skip: page.skip,
      take: page.limit + 1,
      select: {
        slug: true,
        name: true,
        _count: { select: { pages: { where: { page: publishedPosts } } } },
      },
    }),
    prisma.taxonomy.count({ where }),
  ]);

  return {
    items: rows.slice(0, page.limit).map(({ slug, name, _count }) => ({
      slug,
      name,
      postCount: _count.pages,
    })),
    total,
    hasMore: rows.length > page.limit,
  };
}

export async function getPublishedTags(
  pagination: { limit?: number; offset?: number } = {},
): Promise<z.infer<typeof PublicTagBatchSchema>> {
  const { items, total, hasMore } = await getPublishedTaxonomyDirectory(
    "TAG",
    pagination,
  );

  return {
    tags: items.map((tag) => ({ type: "TAG", ...tag })),
    total,
    hasMore,
  };
}

export async function getPublishedCategories(
  pagination: { limit?: number; offset?: number } = {},
): Promise<z.infer<typeof PublicCategoryBatchSchema>> {
  const { items, total, hasMore } = await getPublishedTaxonomyDirectory(
    "CATEGORY",
    pagination,
  );

  return {
    categories: items.map((category) => ({ type: "CATEGORY", ...category })),
    total,
    hasMore,
  };
}

/**
 * Published story summaries with their internal ids, for homepage composition. Without `ids`
 * the results use the list order of getPublishedPosts; with `ids` they are returned in the
 * order of the request, and unavailable ids are omitted.
 */
