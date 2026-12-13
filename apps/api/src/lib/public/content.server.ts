import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import {
  DEFAULT_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  MAX_POSTS_PER_PAGE,
} from "@nextpress/shared";
import { PublicTaxonomyParamsSchema } from "@nextpress/shared/api-contracts";
import {
  ContentSlugSchema,
  pageLayouts,
  resolvePageType,
  richContentText,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { imageVariantConfig, maxGalleryImages } from "@nextpress/shared/media";
import {
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import { publishedPagePaths } from "@/lib/repos/page-hierarchy";

import { publicPublicationWhere } from "./eligibility";
import { parsePublicRichContent } from "./rich-content";
import { projectVariantDescriptors } from "../services/media-variant-projection";

import type {
  PublicContentSchema,
  PublicNavigationSchema,
  PublicPostSummarySchema,
  PublicPostBatchSchema,
  PublicTaxonomyBatchSchema,
  PublicTagBatchSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

const publicContentSelect = {
  slug: true,
  title: true,
  excerpt: true,
  content: true,
  pageDocument: true,
  publishedAt: true,
  author: { select: { name: true } },
  taxonomies: {
    select: { taxonomy: { select: { type: true, slug: true, name: true } } },
  },
  cover: {
    select: {
      id: true,
      key: true,
      url: true,
      alt: true,
      mime: true,
      width: true,
      height: true,
      variants: {
        where: { version: imageVariantConfig.version },
        select: {
          variant: true,
          version: true,
          sourceKey: true,
          width: true,
          height: true,
          mime: true,
          size: true,
        },
      },
    },
  },
} satisfies Prisma.PageSelect;

const publicPageSelect = {
  ...publicContentSelect,
  id: true,
  layout: true,
  listingTaxonomy: { select: { type: true, slug: true } },
  gallery: {
    orderBy: [{ sort: "asc" }, { mediaId: "asc" }],
    take: maxGalleryImages,
    select: {
      media: {
        select: {
          id: true,
          url: true,
          alt: true,
          width: true,
          height: true,
          caption: true,
          mime: true,
          key: true,
          variants: {
            where: { version: imageVariantConfig.version },
            select: {
              variant: true,
              version: true,
              sourceKey: true,
              width: true,
              height: true,
              mime: true,
              size: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PageSelect;

async function projectPublicPage(
  row: Prisma.PageGetPayload<{ select: typeof publicPageSelect }>,
): Promise<PublicPublishedPage> {
  const pageType = resolvePageType(row.layout);
  const filter = PublicTaxonomyParamsSchema.safeParse(row.listingTaxonomy);

  const content = await projectPublicContent(row);

  return {
    ...content,
    pageType,
    ...(pageType === "gallery"
      ? {
          gallery: (row.gallery ?? []).flatMap(
            ({ media: { mime, key, variants, ...media } }) => {
              if (media.url !== `/media/${media.id}`) {
                return [];
              }

              const descriptors = projectVariantDescriptors(
                media.id,
                key,
                variants,
              );

              return [
                {
                  ...media,
                  ...(descriptors.length ? { variants: descriptors } : {}),
                  ...(mime === "image/gif" ? { gif: true as const } : {}),
                },
              ];
            },
          ),
        }
      : {}),
    ...(pageType === "posts" && filter.success
      ? { postsFilter: filter.data }
      : {}),
  };
}

const publicPostSummarySelect = {
  slug: true,
  title: true,
  excerpt: true,
  publishedAt: true,
  author: { select: { name: true } },
  taxonomies: {
    select: { taxonomy: { select: { type: true, slug: true, name: true } } },
  },
  cover: publicContentSelect.cover,
} satisfies Prisma.PageSelect;

type PublicContentRow = Prisma.PageGetPayload<{
  select: typeof publicContentSelect;
}>;
type PublicPostSummaryRow = Prisma.PageGetPayload<{
  select: typeof publicPostSummarySelect;
}>;

const publicPageNavigationSelect = {
  slug: true,
  title: true,
  inHeaderMenu: true,
  inFooterMenu: true,
} satisfies Prisma.PageSelect;

type PublicPageNavigationRow = Prisma.PageGetPayload<{
  select: typeof publicPageNavigationSelect;
}>;

type PublicContent = z.infer<typeof PublicContentSchema>;
type PublicPublishedPost = PublicContent;
type PublicPublishedPage = PublicContent;
type PublicPageNavigation = z.infer<typeof PublicNavigationSchema>;
type PublicPostSummary = z.infer<typeof PublicPostSummarySchema>;
type PublicPostBatch = z.infer<typeof PublicPostBatchSchema>;

function projectPublicCover(
  cover: PublicContentRow["cover"],
): PublicContent["cover"] {
  if (
    !cover ||
    !cover.mime.startsWith("image/") ||
    !/^\/(?!\/)/.test(cover.url) ||
    // Rejecting control characters is intentional at this untrusted URL boundary.
    // eslint-disable-next-line no-control-regex
    /[\\\u0000-\u0020]/.test(cover.url)
  ) {
    return null;
  }

  const variants = projectVariantDescriptors(
    cover.id,
    cover.key,
    cover.variants,
  );

  return {
    url: cover.url,
    alt: cover.alt ?? "",
    ...(variants.length ? { variants } : {}),
    ...(cover.mime === "image/gif" ? { gif: true as const } : {}),
    ...(cover.alt === "" ? { decorative: true as const } : {}),
    width: cover.width,
    height: cover.height,
  };
}

async function projectPublicContent(
  row: PublicContentRow,
): Promise<PublicContent> {
  if (!row.publishedAt) {
    throw new Error("Missing publication time");
  }

  const document = row.pageDocument ? readPageDocument(row.pageDocument) : null;
  const content = parsePublicRichContent(row.content);
  const intro = parsePublicRichContent(row.excerpt);

  const mediaIds = [
    ...new Set([
      ...richContentMediaIds(content),
      ...richContentMediaIds(intro),
      ...(document?.supported ? pageMediaIds(document.document) : []),
    ]),
  ];
  const media = mediaIds.length
    ? await prisma.media.findMany({
        where: { id: { in: mediaIds }, mime: { startsWith: "image/" } },
        select: {
          id: true,
          mime: true,
          key: true,
          width: true,
          height: true,
          variants: {
            where: { version: imageVariantConfig.version },
            select: {
              variant: true,
              version: true,
              sourceKey: true,
              width: true,
              height: true,
              mime: true,
              size: true,
            },
          },
        },
      })
    : [];

  const gifs = media.filter(({ mime }) => mime === "image/gif");
  const contentMedia = media.map(({ id, key, width, height, variants }) => {
    const descriptors = projectVariantDescriptors(id, key, variants);

    return { id, width, height, variants: descriptors };
  });

  return {
    ...(gifs.length ? { gifMediaIds: gifs.map(({ id }) => id) } : {}),
    ...(contentMedia.length ? { contentMedia } : {}),
    ...(row.pageDocument
      ? { pageDocument: document?.supported ? document.document : null }
      : {}),
    slug: row.slug,
    title: row.title,
    summary: richContentText(intro),
    intro,
    content,
    publishedAt: row.publishedAt.toISOString(),
    author: row.author?.name ? { name: row.author.name } : null,
    taxonomies: row.taxonomies.map(({ taxonomy }) => ({
      type: taxonomy.type,
      slug: taxonomy.slug,
      name: taxonomy.name,
    })),
    cover: projectPublicCover(row.cover),
  };
}

function projectPublicPostSummary(
  row: PublicPostSummaryRow,
): PublicPostSummary {
  if (!row.publishedAt) {
    throw new Error("Missing publication time");
  }

  return {
    cover: projectPublicCover(row.cover),
    slug: row.slug,
    title: row.title,
    summary: richContentText(parsePublicRichContent(row.excerpt)),
    publishedAt: row.publishedAt.toISOString(),
    author: row.author?.name ? { name: row.author.name } : null,
    taxonomies: row.taxonomies.map(({ taxonomy }) => ({
      type: taxonomy.type,
      slug: taxonomy.slug,
      name: taxonomy.name,
    })),
  };
}

/** A public post must have an explicit publication time at or before this request. */
export async function getPublishedPost(
  slug: string,
): Promise<PublicPublishedPost | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const row = await prisma.page.findFirst({
    where: {
      slug,
      type: "POST",
      ...publicPublicationWhere(new Date()),
    },
    select: publicContentSelect,
  });

  if (!row?.publishedAt) {
    return null;
  }

  return projectPublicContent(row);
}

/** Static pages use the same strict publication boundary as public posts. */
export async function getPublishedPage(
  slug: string,
  expectedPath?: string,
): Promise<PublicPublishedPage | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const now = new Date();
  const match = await prisma.$transaction(
    async (tx) => {
      const row = await tx.page.findFirst({
        where: { slug, type: "PAGE", ...publicPublicationWhere(now) },
        select: publicPageSelect,
      });

      if (!row?.publishedAt) {
        return null;
      }

      const paths = await publishedPagePaths(tx, [row.id], now);
      const canonicalPath = paths.get(row.id);

      return canonicalPath && (!expectedPath || expectedPath === canonicalPath)
        ? { row, canonicalPath }
        : null;
    },
    { isolationLevel: "RepeatableRead" },
  );

  return match
    ? {
        ...(await projectPublicPage(match.row)),
        canonicalPath: match.canonicalPath,
      }
    : null;
}

export async function getPublishedHome(): Promise<PublicPublishedPage | null> {
  const row = await prisma.page.findFirst({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      ...publicPublicationWhere(new Date()),
    },
    select: publicPageSelect,
  });

  return row?.publishedAt ? projectPublicPage(row) : null;
}

/** Navigation is selected only from pages currently available to the public. */
export async function getPublicPageNavigation(): Promise<PublicPageNavigation> {
  const rows = await prisma.page.findMany({
    where: {
      type: "PAGE",
      ...publicPublicationWhere(new Date()),
      OR: [{ inHeaderMenu: true }, { inFooterMenu: true }],
    },
    // The model has no menu position; title and slug give stable alphabetical ordering.
    orderBy: [{ title: "asc" }, { slug: "asc" }],
    select: publicPageNavigationSelect,
  });

  const project = ({ slug, title }: PublicPageNavigationRow) => ({
    slug,
    title,
  });

  return {
    header: rows.filter(({ inHeaderMenu }) => inHeaderMenu).map(project),
    footer: rows.filter(({ inFooterMenu }) => inFooterMenu).map(project),
  };
}

/** Published summaries only; limit + 1 indicates whether another bounded batch exists. */
export async function getPublishedPosts({
  limit = DEFAULT_POSTS_PER_PAGE,
  offset = 0,
  taxonomy,
  now = new Date(),
}: {
  limit?: number;
  offset?: number;
  taxonomy?: z.infer<typeof PublicTaxonomyParamsSchema>;
  now?: Date;
} = {}): Promise<PublicPostBatch> {
  const boundedLimit = Number.isFinite(limit)
    ? Math.min(MAX_POSTS_PER_PAGE, Math.max(1, Math.floor(limit)))
    : DEFAULT_POSTS_PER_PAGE;
  const skip = Number.isFinite(offset)
    ? Math.min(MAX_POSTS_OFFSET, Math.max(0, Math.floor(offset)))
    : 0;

  const rows = await prisma.page.findMany({
    where: {
      ...(taxonomy
        ? {
            taxonomies: {
              some: { taxonomy: { type: taxonomy.type, slug: taxonomy.slug } },
            },
          }
        : {}),
      type: "POST",
      ...publicPublicationWhere(now),
    },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
    skip,
    take: boundedLimit + 1,
    select: publicPostSummarySelect,
  });

  const hasMore = rows.length > boundedLimit;

  return {
    posts: rows.slice(0, boundedLimit).map(projectPublicPostSummary),
    hasMore,
  };
}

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

export async function getPublishedTags({
  limit = DEFAULT_POSTS_PER_PAGE,
  offset = 0,
}: { limit?: number; offset?: number } = {}): Promise<
  z.infer<typeof PublicTagBatchSchema>
> {
  const boundedLimit = Number.isFinite(limit)
    ? Math.min(MAX_POSTS_PER_PAGE, Math.max(1, Math.floor(limit)))
    : DEFAULT_POSTS_PER_PAGE;
  const skip = Number.isFinite(offset)
    ? Math.min(MAX_POSTS_OFFSET, Math.max(0, Math.floor(offset)))
    : 0;

  const rows = await prisma.taxonomy.findMany({
    where: {
      type: "TAG",
      pages: {
        some: {
          page: {
            type: "POST",
            ...publicPublicationWhere(new Date()),
          },
        },
      },
    },
    orderBy: { slug: "asc" },
    take: boundedLimit + 1,
    skip,
    select: { type: true, slug: true, name: true },
  });

  return {
    tags: rows
      .slice(0, boundedLimit)
      .map(({ slug, name }) => ({ type: "TAG", slug, name })),
    hasMore: rows.length > boundedLimit,
  };
}
