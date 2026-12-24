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

import type { ContentActor } from "@/lib/auth/content-access";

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

/**
 * Whether the published Homepage currently selects this page as its base. Such a page is not a
 * separate public page: its URL redirects to the Homepage, and it cannot be deleted or re-typed.
 */
export async function isHomepageBaseSelected(
  pageId: string,
  now = new Date(),
): Promise<boolean> {
  const home = await prisma.page.findFirst({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      ...publicPublicationWhere(now),
      homepageComposition: { path: ["base", "pageId"], equals: pageId },
    },
    select: { homepageComposition: true },
  });

  if (!home) {
    return false;
  }

  const { base } = readHomepageSettings(home.homepageComposition);

  if (base.mode !== "page" || base.pageId !== pageId) {
    return false;
  }

  // The public resolver falls back to the latest stories for any other page, so only an eligible
  // published standard page may redirect to the Homepage.
  const eligible = await prisma.page.findFirst({
    where: {
      id: pageId,
      type: "PAGE",
      layout: pageLayouts.standard,
      ...publicPublicationWhere(now),
    },
    select: { id: true },
  });

  return eligible !== null;
}

export async function readStoredAnnouncementSettings(): Promise<AnnouncementSettings> {
  const row = await prisma.siteSettings.findUnique({
    where: { id: SITE_SETTINGS_ID },
    select: { announcementSettings: true },
  });

  return readAnnouncementSettings(row?.announcementSettings);
}

/**
 * Labels for the selected stories, pages and categories, for the Admin editor. A reference the viewer
 * cannot see is never named: it is listed as unavailable with no title, slug or cover, so a caller
 * cannot read drafts of other authors by sending their ids. Missing ids get the same placeholder.
 */
export async function readHomepageReferenceLabels(
  settings: HomepageSettings,
  viewer: ContentActor | null,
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
  const basePage = await readBasePageLabel(settings, viewer, now);

  return {
    basePage,
    posts: referencedIds.map((id) => {
      const post = byId.get(id);

      return post
        ? toPostReference(id, post, now, viewer)
        : hiddenPostReference(id);
    }),
    categories: categoryIds.flatMap((id) => {
      const category = categoryById.get(id);

      return category ? [category] : [];
    }),
  };
}

/** The selected base page, labelled for the editor. Only standard pages can be a base. */
async function readBasePageLabel(
  settings: HomepageSettings,
  viewer: ContentActor | null,
  now: Date,
): Promise<AdminHomepageSettings["references"]["basePage"]> {
  const { mode, pageId } = settings.base;

  if (mode !== "page" || pageId === null) {
    return null;
  }

  const page = await prisma.page.findFirst({
    where: { id: pageId, type: "PAGE" },
    select: {
      id: true,
      title: true,
      slug: true,
      layout: true,
      status: true,
      publishedAt: true,
      authorId: true,
    },
  });

  if (!page) {
    return hiddenBasePage(pageId);
  }

  const available =
    page.layout === pageLayouts.standard &&
    page.status === "PUBLISHED" &&
    page.publishedAt !== null &&
    page.publishedAt <= now;

  if (!available && !mayEditReference(viewer, page.authorId)) {
    return hiddenBasePage(pageId);
  }

  return {
    id: page.id,
    title: page.title,
    slug: page.slug,
    available,
  };
}

function hiddenBasePage(id: string) {
  return { id, title: "", slug: "", available: false };
}

function hiddenPostReference(
  id: string,
  contentType: "POST" | "STANDARD" | "GALLERY" = "STANDARD",
) {
  return {
    id,
    title: "",
    slug: "",
    available: false,
    contentType,
    cover: null,
  };
}

/** Admins and editors edit every page; an author edits only their own. Anyone else sees no draft detail. */
function mayEditReference(
  viewer: ContentActor | null,
  authorId: string | null,
) {
  if (!viewer) {
    return false;
  }

  if (viewer.role === "ADMIN" || viewer.role === "EDITOR") {
    return true;
  }

  return (
    viewer.role === "AUTHOR" && authorId !== null && authorId === viewer.id
  );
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
            authorId: true,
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
  viewer: ContentActor | null,
) {
  const available =
    post.status === "PUBLISHED" &&
    post.publishedAt !== null &&
    post.publishedAt <= now;

  const contentType =
    post.type === "POST"
      ? ("POST" as const)
      : post.layout === pageLayouts.gallery
        ? ("GALLERY" as const)
        : ("STANDARD" as const);

  if (!available && !mayEditReference(viewer, post.authorId)) {
    return hiddenPostReference(id, contentType);
  }

  return {
    id,
    title: post.title,
    slug: post.slug,
    available,
    contentType,
    cover: post.cover,
  };
}
