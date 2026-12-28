import { Prisma } from "@nextpress/db/generated/prisma/client";
import { prisma } from "@nextpress/db/src/client";

import {
  contentWriteWhere,
  type ContentActor,
} from "@/lib/auth/content-access";
import { escapeListSearch } from "@/lib/validation/list-query";

import type { TaxonomyListFiltersSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export type TaxonomyListFilters = z.infer<typeof TaxonomyListFiltersSchema>;

export type TaxonomyType = "TAG" | "CATEGORY";

export class TaxonomyScopeError extends Error {
  constructor(type: TaxonomyType = "TAG") {
    super(type === "CATEGORY" ? "Invalid category IDs" : "Invalid tag IDs");
  }
}

/** Every ID must name an existing taxonomy of the given type; a tag ID is never accepted as a category. */
export async function validateTaxonomyIds(
  ids: string[],
  type: TaxonomyType,
  db: Pick<Prisma.TransactionClient, "taxonomy"> = prisma,
) {
  const unique = [...new Set(ids)];

  if (!unique.length) {
    return;
  }

  const found = await db.taxonomy.findMany({
    where: { id: { in: unique }, type },
    select: { id: true },
  });

  if (found.length !== unique.length) {
    throw new TaxonomyScopeError(type);
  }
}

export type TagDto = {
  id: string;
  name: string;
  slug: string;
};

/**
 * Internal helper to map a taxonomy record to a TagDto.
 */
function mapTaxonomyToTagDto(t: {
  id: string;
  name: string;
  slug: string;
}): TagDto {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
  };
}

/**
 * Find tags by a pre-normalized search query (name or slug).
 * The query should already be trimmed and non-empty in the service layer.
 */
export async function searchTagsRaw(query: string): Promise<TagDto[]> {
  const items = await prisma.taxonomy.findMany({
    where: {
      type: "TAG",
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { slug: { contains: query } }, // service may pass slugified query here
      ],
    },
    orderBy: { name: "asc" },
    take: 20,
  });

  return items.map(mapTaxonomyToTagDto);
}

/**
 * Find a tag by name using a case-insensitive comparison.
 * The name should already be trimmed in the service layer.
 */
export async function findTagByNameInsensitive(
  name: string,
): Promise<TagDto | null> {
  const existing = await prisma.taxonomy.findFirst({
    where: {
      type: "TAG",
      name: { equals: name, mode: "insensitive" },
    },
  });

  return existing ? mapTaxonomyToTagDto(existing) : null;
}

/**
 * Find a tag by slug.
 */
export async function findTagBySlug(slug: string): Promise<TagDto | null> {
  const found = await prisma.taxonomy.findUnique({
    where: { slug },
  });

  if (!found || found.type !== "TAG") {
    return null;
  }

  return mapTaxonomyToTagDto(found);
}

/**
 * Create a new tag with the given name and slug.
 * The name and slug should be fully validated and normalized in the service layer.
 */
export async function createTagRecord(
  name: string,
  slug: string,
): Promise<TagDto> {
  const created = await prisma.taxonomy.create({
    data: {
      type: "TAG",
      name,
      slug,
    },
  });

  return mapTaxonomyToTagDto(created);
}

/**
 * Delete a tag by ID.
 * Returns the deleted TagDto or null if the tag did not exist.
 */
export async function deleteTagRecord(id: string): Promise<TagDto | null> {
  try {
    const deleted = await prisma.taxonomy.delete({
      where: { id, type: "TAG" },
    });

    return mapTaxonomyToTagDto(deleted);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return null;
    }

    throw error;
  }
}

/**
 * Fetch the linked taxonomies of one type for a Page (via PageOnTaxonomy).
 */
export async function getTaxonomiesForPage(
  pageId: string,
  type: TaxonomyType,
): Promise<TagDto[]> {
  const links = await prisma.pageOnTaxonomy.findMany({
    where: { pageId, taxonomy: { type } },
    include: { taxonomy: true },
  });

  return links.map((l) => mapTaxonomyToTagDto(l.taxonomy));
}

/**
 * Replace the Page's links of one taxonomy type. Links of the other type are left as they are, so a
 * tag edit never clears the categories and the reverse.
 */
export async function setTaxonomyLinks(
  pageId: string,
  type: TaxonomyType,
  ids: string[],
  transaction?: Prisma.TransactionClient,
  actor?: ContentActor,
): Promise<void> {
  const replace = async (tx: Prisma.TransactionClient) => {
    // Keep classification stable through assignment as well as checking existence.
    // NOWAIT is compatible with legacy deletes holding a target before a Page lock.
    for (const id of [...new Set(ids)].sort()) {
      await tx.$queryRaw`SELECT id FROM "Taxonomy" WHERE id = ${id} FOR SHARE NOWAIT`;
    }

    await validateTaxonomyIds(ids, type, tx);

    if (!transaction) {
      // Recheck ownership atomically and advance the token for standalone writers.
      // The database trigger acquires the same fence as scalar and private saves.
      await tx.page.update({
        where: { id: pageId, ...(actor ? contentWriteWhere(actor) : {}) },
        data: { workingVersion: { increment: 1 } },
      });
    }

    await tx.page.findUniqueOrThrow({
      where: { id: pageId },
      select: { id: true },
    });
    await tx.pageOnTaxonomy.deleteMany({
      where: { pageId, taxonomy: { type } },
    });

    if (ids.length) {
      await tx.pageOnTaxonomy.createMany({
        data: ids.map((taxonomyId) => ({ pageId, taxonomyId })),
        skipDuplicates: true,
      });
    }
  };

  if (transaction) {
    await replace(transaction);
  } else {
    await prisma.$transaction(replace);
  }
}

/**
 * Tag DTO extended with usage count.
 * `usedCount` represents how many posts reference this tag.
 */
export type TagWithUsageDto = TagDto & { usedCount: number };

/**
 * List all tags together with their usage count.
 * Usage is calculated based on PageOnTaxonomy relations.
 */
export async function listTagsWithUsage(): Promise<TagWithUsageDto[]> {
  const items = await prisma.taxonomy.findMany({
    where: { type: "TAG" },
    orderBy: { name: "asc" },
    take: 500,
    select: {
      id: true,
      name: true,
      slug: true,
      _count: { select: { pages: { where: { page: { type: "POST" } } } } },
    },
  });

  return items.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    usedCount: t._count.pages,
  }));
}

export async function listTaxonomyPage(
  {
    type,
    q,
    sort = "name",
    direction = "asc",
    usage = "all",
  }: TaxonomyListFilters,
  page: number,
  limit: number,
) {
  const offset = (page - 1) * limit;
  const pattern = q ? "%" + escapeListSearch(q) + "%" : undefined;
  const where = Prisma.sql`t.type = ${type}::"TaxonomyType"
    ${pattern ? Prisma.sql`AND (t.name ILIKE ${pattern} OR t.slug ILIKE ${pattern})` : Prisma.empty}`;
  const columns = {
    name: Prisma.sql`t.name`,
    slug: Prisma.sql`t.slug`,
    usedCount: Prisma.sql`"usedCount"`,
  };
  const order = direction === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  // Unused tags have no posts, so they are cleanup candidates.
  const unusedOnly = usage === "unused";
  const unusedHaving = unusedOnly
    ? Prisma.sql`HAVING count(post.id) = 0`
    : Prisma.empty;

  return prisma.$transaction(
    async (tx) => {
      // The count used for ordering must match the displayed post-only count.
      const items = await tx.$queryRaw<TagWithUsageDto[]>`
      SELECT t.id, t.name, t.slug, count(post.id)::integer AS "usedCount"
      FROM "Taxonomy" AS t
      LEFT JOIN "PageOnTaxonomy" AS link ON link."taxonomyId" = t.id
      LEFT JOIN "Page" AS post ON post.id = link."pageId" AND post.type = 'POST'
      WHERE ${where}
      GROUP BY t.id
      ${unusedHaving}
      ORDER BY ${columns[sort]} ${order}, t.id ASC
      LIMIT ${limit} OFFSET ${offset}
    `;

      const total = await countTaxonomies(tx, where, unusedOnly);

      return { items, total, page, limit, pages: Math.ceil(total / limit) };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

/** Counts the same rows the list filters: unused tags are those without any post link. */
async function countTaxonomies(
  tx: Prisma.TransactionClient,
  where: Prisma.Sql,
  unusedOnly: boolean,
) {
  const [{ total } = { total: 0 }] = unusedOnly
    ? await tx.$queryRaw<{ total: number }[]>`
      SELECT count(*)::integer AS total
      FROM (
        SELECT t.id
        FROM "Taxonomy" AS t
        LEFT JOIN "PageOnTaxonomy" AS link ON link."taxonomyId" = t.id
        LEFT JOIN "Page" AS post ON post.id = link."pageId" AND post.type = 'POST'
        WHERE ${where}
        GROUP BY t.id
        HAVING count(post.id) = 0
      ) AS unused_tags
    `
    : await tx.$queryRaw<{ total: number }[]>`
      SELECT count(*)::integer AS total FROM "Taxonomy" AS t WHERE ${where}
    `;

  return total;
}
