import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import { PublicTaxonomyParamsSchema } from "@nextpress/shared/api-contracts";
import {
  resolvePageType,
  richContentText,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { imageVariantConfig, maxGalleryImages } from "@nextpress/shared/media";
import {
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import { parsePublicRichContent } from "./rich-content";
import { projectVariantDescriptors } from "../services/media-variant-projection";

import type {
  PublicContentSchema,
  PublicNavigationSchema,
  PublicPostSummarySchema,
  PublicPostBatchSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export const publicContentSelect = {
  slug: true,
  title: true,
  excerpt: true,
  content: true,
  pageDocument: true,
  publishedAt: true,
  editorialLabel: true,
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

export const publicPageSelect = {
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

export async function projectPublicPage(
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

export const publicPostSummarySelect = {
  slug: true,
  title: true,
  excerpt: true,
  // Stored at write time, so summaries never load article bodies.
  readingMinutes: true,
  editorialLabel: true,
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

export const publicPageNavigationSelect = {
  slug: true,
  title: true,
  inHeaderMenu: true,
  inFooterMenu: true,
} satisfies Prisma.PageSelect;

export type PublicPageNavigationRow = Prisma.PageGetPayload<{
  select: typeof publicPageNavigationSelect;
}>;

type PublicContent = z.infer<typeof PublicContentSchema>;
export type PublicPublishedPost = PublicContent;
export type PublicPublishedPage = PublicContent;
export type PublicPageNavigation = z.infer<typeof PublicNavigationSchema>;
export type PublicPostSummary = z.infer<typeof PublicPostSummarySchema>;
export type PublicPostBatch = z.infer<typeof PublicPostBatchSchema>;

export function projectPublicCover(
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

/** Image records referenced by page content, read with only the variants the public may use. */
async function findReferencedImages(mediaIds: string[]) {
  if (!mediaIds.length) {
    return [];
  }

  return prisma.media.findMany({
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
  });
}

export async function projectPublicContent(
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
  const media = await findReferencedImages(mediaIds);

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
    editorialLabel: row.editorialLabel,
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

export function projectPublicPostSummary(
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
    readingMinutes: row.readingMinutes,
    editorialLabel: row.editorialLabel,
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
