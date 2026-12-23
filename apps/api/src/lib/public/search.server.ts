import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import { PublicSearchQuerySchema } from "@nextpress/shared/api-contracts";
import { richContentText } from "@nextpress/shared/content";

import { publicPublicationWhere } from "./eligibility";
import { parsePublicRichContent } from "./rich-content";

import type { z } from "zod";

const pageSize = 10;

const searchSelect = {
  type: true,
  slug: true,
  title: true,
  excerpt: true,
  publishedAt: true,
  taxonomies: {
    select: { taxonomy: { select: { type: true, slug: true, name: true } } },
  },
} satisfies Prisma.PageSelect;

const searchOrder: Prisma.PageOrderByWithRelationInput[] = [
  { publishedAt: "desc" },
  { slug: "asc" },
];

export async function searchPublishedContent(
  input: z.input<typeof PublicSearchQuerySchema>,
) {
  const query = PublicSearchQuerySchema.parse(input);
  const published = publicPublicationWhere(new Date());

  const taxonomies = await prisma.taxonomy.findMany({
    where: { pages: { some: { page: { ...published, type: "POST" } } } },
    select: { type: true, slug: true, name: true },
    orderBy: { slug: "asc" },
  });

  if (!query.q) {
    return { results: [], total: 0, taxonomies };
  }

  const { where, title } = searchFilter(query, published, query.q);
  const skip = (query.page - 1) * pageSize;
  const total = await prisma.page.count({ where });

  const rows =
    query.sort === "newest"
      ? await prisma.page.findMany({
          where,
          select: searchSelect,
          orderBy: searchOrder,
          skip,
          take: pageSize,
        })
      : await findRelevantRows({ where, title, skip });

  return {
    total,
    taxonomies,
    results: rows.map(projectSearchResult),
  };
}

/** The where clause for one search: publication boundary, type, taxonomy assignments and the term. */
function searchFilter(
  query: z.infer<typeof PublicSearchQuerySchema>,
  published: ReturnType<typeof publicPublicationWhere>,
  text: string,
) {
  const term = text.replace(/[\\%_]/g, "\\$&");
  const title = {
    title: { contains: term, mode: "insensitive" },
  } satisfies Prisma.PageWhereInput;
  const assignments =
    query.type === "pages"
      ? []
      : [
          ...(query.category
            ? [{ type: "CATEGORY" as const, slug: query.category }]
            : []),
          ...(query.tag ? [{ type: "TAG" as const, slug: query.tag }] : []),
        ];
  const where: Prisma.PageWhereInput = {
    ...published,
    ...(query.type !== "all"
      ? { type: query.type === "posts" ? "POST" : "PAGE" }
      : {}),
    AND: assignments.map((taxonomy) => ({
      type: "POST",
      taxonomies: { some: { taxonomy } },
    })),
    OR: [
      title,
      ...(["excerpt", "content", "pageDocument"] as const).map((field) => ({
        [field]: { contains: term, mode: "insensitive" },
      })),
    ],
  };

  return { where, title };
}

/**
 * Relevance ranking: title matches come first, then body matches. Two disjoint tiers keep
 * ranking and pagination in PostgreSQL, without loading the corpus.
 */
async function findRelevantRows({
  where,
  title,
  skip,
}: {
  where: Prisma.PageWhereInput;
  title: Prisma.PageWhereInput;
  skip: number;
}) {
  const titleWhere = { AND: [where, title] };
  const titleCount = await prisma.page.count({ where: titleWhere });

  const titleRows =
    skip < titleCount
      ? await prisma.page.findMany({
          where: titleWhere,
          select: searchSelect,
          orderBy: searchOrder,
          skip,
          take: pageSize,
        })
      : [];
  const bodyRows =
    titleRows.length < pageSize
      ? await prisma.page.findMany({
          where: { AND: [where, { NOT: title }] },
          select: searchSelect,
          orderBy: searchOrder,
          skip: Math.max(0, skip - titleCount),
          take: pageSize - titleRows.length,
        })
      : [];

  return [...titleRows, ...bodyRows];
}

function projectSearchResult(row: {
  type: "POST" | "PAGE";
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: Date | null;
  taxonomies: { taxonomy: { type: string; slug: string; name: string } }[];
}) {
  if (!row.publishedAt) {
    throw new Error("Missing publication time");
  }

  return {
    type: row.type,
    slug: row.slug,
    title: row.title,
    summary: richContentText(parsePublicRichContent(row.excerpt)).slice(0, 300),
    publishedAt: row.publishedAt.toISOString(),
    author: null,
    cover: null,
    taxonomies:
      row.type === "POST" ? row.taxonomies.map(({ taxonomy }) => taxonomy) : [],
  };
}
