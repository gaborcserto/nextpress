import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { pageLayouts } from "@nextpress/shared/content";
import {
  readAnnouncementSettings,
  readHomepageSettings,
  type AdminHomepageSettings,
  type AnnouncementSettings,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { publicPublicationWhere } from "@/lib/public/eligibility";

import { SITE_SETTINGS_ID } from "./site-settings";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

/**
 * Records a carousel slide may refer to: published posts, and standard or gallery pages. Other
 * page layouts, such as Home and the posts listing, are never slides.
 */
export const homepageCarouselContentWhere: Prisma.PageWhereInput = {
  OR: [
    { type: "POST" },
    {
      type: "PAGE",
      layout: { in: [pageLayouts.standard, pageLayouts.gallery] },
    },
  ],
};

/** Every content, post or category id a homepage configuration refers to, unique and in order. */
export function homepageReferenceIds(settings: HomepageSettings) {
  return {
    // Carousel entries may be posts or pages.
    contentIds: [...new Set(settings.carousel.contentIds)],
    // Featured stories and the ticker accept published posts only.
    postIds: [
      ...new Set([...settings.featured.postIds, ...settings.ticker.postIds]),
    ],
    categoryIds: [...new Set(settings.categories.categoryIds)],
  };
}

/**
 * The composition of the published Home page. Drafts and unpublished Home pages never reach the
 * public site: an absent or unpublished Home page yields the automatic defaults.
 */
export async function readPublishedHomepageComposition(
  now = new Date(),
): Promise<HomepageSettings> {
  const page = await prisma.page.findFirst({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      ...publicPublicationWhere(now),
    },
    select: { homepageComposition: true },
  });

  return readHomepageSettings(page?.homepageComposition);
}

export async function readStoredAnnouncementSettings(): Promise<AnnouncementSettings> {
  const row = await prisma.siteSettings.findUnique({
    where: { id: SITE_SETTINGS_ID },
    select: { announcementSettings: true },
  });

  return readAnnouncementSettings(row?.announcementSettings);
}

/** Labels for the selected stories and categories, for the Admin editor. */
export async function readHomepageReferenceLabels(
  settings: HomepageSettings,
  now = new Date(),
): Promise<AdminHomepageSettings["references"]> {
  const { contentIds, postIds, categoryIds } = homepageReferenceIds(settings);
  const referencedIds = [...new Set([...contentIds, ...postIds])];
  const [posts, categories] = await loadReferenceRecords(
    referencedIds,
    categoryIds,
  );

  const byId = new Map(posts.map((post) => [post.id, post]));
  const categoryById = new Map(categories.map((item) => [item.id, item]));

  return {
    posts: referencedIds.flatMap((id) => {
      const post = byId.get(id);

      return post ? [toPostReference(id, post, now)] : [];
    }),
    categories: categoryIds.flatMap((id) => {
      const category = categoryById.get(id);

      return category ? [category] : [];
    }),
  };
}

function loadReferenceRecords(referencedIds: string[], categoryIds: string[]) {
  return Promise.all([
    referencedIds.length
      ? prisma.page.findMany({
          where: {
            AND: [{ id: { in: referencedIds } }, homepageCarouselContentWhere],
          },
          select: {
            id: true,
            title: true,
            slug: true,
            type: true,
            layout: true,
            status: true,
            publishedAt: true,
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
          },
        })
      : [],
    categoryIds.length
      ? prisma.taxonomy.findMany({
          where: { id: { in: categoryIds }, type: "CATEGORY" },
          select: { id: true, name: true, slug: true },
        })
      : [],
  ]);
}

/** A reference is available only when its page is published and its publication date has arrived. */
function toPostReference(
  id: string,
  post: Awaited<ReturnType<typeof loadReferenceRecords>>[0][number],
  now: Date,
) {
  const available =
    post.status === "PUBLISHED" &&
    post.publishedAt !== null &&
    post.publishedAt <= now;

  return {
    id,
    title: post.title,
    slug: post.slug,
    available,
    contentType:
      post.type === "POST"
        ? ("POST" as const)
        : post.layout === pageLayouts.gallery
          ? ("GALLERY" as const)
          : ("STANDARD" as const),
    cover: post.cover,
  };
}
