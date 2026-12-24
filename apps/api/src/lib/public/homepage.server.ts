import "server-only";

import { prisma } from "@nextpress/db";
import { pageLayouts } from "@nextpress/shared/content";
import {
  HOMEPAGE_LIMITS,
  publicAnnouncementOf,
  type AnnouncementSettings,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import {
  readPublishedHomepageComposition,
  readStoredAnnouncementSettings,
} from "@/lib/settings/homepage-settings.server";

import { publicPublicationWhere } from "./eligibility";
import {
  findPublishedPageSlides,
  findPublishedPostSummaries,
} from "./public-listings.server";

import type { PublicHomepageSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

import type { PublicPostSummary } from "./public-content-projection.server";

export type PublicHomepage = z.infer<typeof PublicHomepageSchema>;
export type HomepageTemplate = "minimal" | "magazine";

type Story = { id: string; summary: PublicPostSummary };

type CarouselSlide = PublicHomepage["carousel"][number];

/** Automatic featured size. Templates display only the subset their layout supports. */
const AUTOMATIC_FEATURED_COUNT = 3;

/**
 * Carousel slides. Automatic mode shows the latest posts. Manual mode keeps the editor's order and
 * mixes published posts with standard and gallery pages; an id that is neither is dropped.
 */
async function selectCarousel({
  mode,
  ids,
  count,
  now,
}: {
  mode: HomepageSettings["carousel"]["mode"];
  ids: string[];
  count: number;
  now: Date;
}): Promise<Array<{ id: string; slide: CarouselSlide }>> {
  if (mode === "manual") {
    const [posts, pages] = await Promise.all([
      findPublishedPostSummaries({ ids, take: ids.length, now }),
      findPublishedPageSlides({ ids, now }),
    ]);
    const postById = new Map(posts.map((post) => [post.id, post]));
    const pageById = new Map(pages.map((page) => [page.id, page]));

    return ids
      .flatMap((id): Array<{ id: string; slide: CarouselSlide }> => {
        const post = postById.get(id);
        const page = pageById.get(id);

        if (post) {
          return [{ id, slide: { kind: "POST", ...post.summary } }];
        }

        return page ? [{ id, slide: page.slide }] : [];
      })
      .slice(0, count);
  }

  const latest = await findPublishedPostSummaries({ take: count, now });

  return latest.map(({ id, summary }) => ({
    id,
    slide: { kind: "POST", ...summary },
  }));
}

/**
 * Manual selections are honoured exactly as chosen. Automatic selections skip stories that an
 * earlier section already shows, so carousel and featured stories do not repeat.
 */
async function selectStories({
  mode,
  ids,
  count,
  skip,
  now,
}: {
  mode: HomepageSettings["carousel"]["mode"];
  ids: string[];
  count: number;
  skip: ReadonlySet<string>;
  now: Date;
}): Promise<Story[]> {
  if (mode === "manual") {
    const stories = await findPublishedPostSummaries({
      ids,
      take: ids.length,
      now,
    });

    return stories.slice(0, count);
  }

  const candidates = await findPublishedPostSummaries({
    take: count + skip.size,
    now,
  });

  return candidates.filter(({ id }) => !skip.has(id)).slice(0, count);
}

/**
 * Latest stories follow publication order. Exclusion is applied before the limit, so the section
 * fills with eligible stories. A short list stays short: a displayed story is never repeated.
 */
async function selectLatest({
  limit,
  excludeDisplayed,
  displayed,
  now,
}: {
  limit: number;
  excludeDisplayed: boolean;
  displayed: ReadonlySet<string>;
  now: Date;
}): Promise<Story[]> {
  const rows = await findPublishedPostSummaries({
    take: excludeDisplayed ? limit + displayed.size : limit,
    now,
  });

  if (!excludeDisplayed) {
    return rows.slice(0, limit);
  }

  return rows.filter(({ id }) => !displayed.has(id)).slice(0, limit);
}

async function selectCategorySections(
  categoryIds: string[],
  avoid: ReadonlySet<string>,
  now: Date,
): Promise<PublicHomepage["categories"]> {
  if (categoryIds.length === 0) {
    return [];
  }

  const taxonomies = await prisma.taxonomy.findMany({
    where: { id: { in: categoryIds }, type: "CATEGORY" },
    select: { id: true, slug: true, name: true },
  });

  // Keep the editor's order and drop categories that no longer exist.
  const ordered = categoryIds.flatMap((id) => {
    const taxonomy = taxonomies.find((item) => item.id === id);

    return taxonomy ? [taxonomy] : [];
  });

  const sections = await Promise.all(
    ordered.map(async (taxonomy) => {
      const rows = await findPublishedPostSummaries({
        taxonomyId: taxonomy.id,
        take: HOMEPAGE_LIMITS.categoryStories + avoid.size,
        now,
      });

      const preferred = rows.filter(({ id }) => !avoid.has(id));
      const stories =
        preferred.length >= HOMEPAGE_LIMITS.categoryStories ? preferred : rows;

      return {
        taxonomy: {
          type: "CATEGORY" as const,
          slug: taxonomy.slug,
          name: taxonomy.name,
        },
        posts: stories
          .slice(0, HOMEPAGE_LIMITS.categoryStories)
          .map(({ summary }) => summary),
      };
    }),
  );

  // A category with no visible story is omitted rather than rendered empty.
  return sections.filter(({ posts }) => posts.length > 0);
}

/**
 * The homepage as one template renders it. Carousel, featured, base list, category sections and
 * ticker are resolved here, so publication visibility, deduplication and empty-section rules are
 * enforced once for both templates. A section is resolved only when its switch is on and
 * the template supports it; carousel visibility is the template-specific part of the composition.
 * Configuration of disabled or unsupported sections is kept in the Home page, not sent here.
 */
export async function getPublishedHomepage(
  template: HomepageTemplate = "minimal",
  now = new Date(),
): Promise<PublicHomepage> {
  const [settings, announcement] = await Promise.all([
    readPublishedHomepageComposition(now),
    readStoredAnnouncementSettings(),
  ]);

  return resolveHomepage(settings, announcement, template, now);
}

/**
 * Resolves an unsaved Home page composition for Live Preview. Selection still goes through the
 * public visibility rules, so a draft pick of an unpublished or scheduled story is never returned.
 */
export async function resolveDraftHomepage(
  settings: HomepageSettings,
  template: HomepageTemplate,
  now = new Date(),
): Promise<PublicHomepage> {
  return resolveHomepage(
    settings,
    await readStoredAnnouncementSettings(),
    template,
    now,
  );
}

async function resolveHomepage(
  settings: HomepageSettings,
  announcement: AnnouncementSettings,
  template: HomepageTemplate,
  now: Date,
): Promise<PublicHomepage> {
  const magazine = template === "magazine";
  const basePage = await resolveBasePage(settings.base, now);

  const { carousel, featured, shownInMain } = await selectStorySections(
    settings,
    template,
    now,
  );

  // The latest list is the base only when no published page is selected, and it skips displayed stories.
  const latest = basePage
    ? []
    : await selectLatest({
        limit: settings.base.latest.limit,
        excludeDisplayed: settings.base.latest.excludeDisplayed,
        displayed: shownInMain,
        now,
      });
  const categories =
    magazine && settings.categories.enabled
      ? await selectCategorySections(
          settings.categories.categoryIds,
          new Set([...shownInMain, ...latest.map(({ id }) => id)]),
          now,
        )
      : [];
  const ticker =
    magazine && settings.ticker.enabled
      ? await selectTicker(settings.ticker.postIds, now)
      : [];

  return {
    order: settings.order,
    basePage,
    carousel: carousel.map(({ slide }) => slide),
    featured: featured.map(({ summary }) => summary),
    featuredLayout: settings.featured.layout,
    latest: latest.map(({ summary }) => summary),
    categories,
    ticker,
    announcement: publicAnnouncementOf(announcement),
  };
}

/**
 * The selected base page when it is still publishable. A page that is unpublished, scheduled or
 * no longer a standard page falls back to the latest stories, so the public Home never goes empty
 * because of a stale selection.
 */
async function resolveBasePage(
  base: HomepageSettings["base"],
  now: Date,
): Promise<{ slug: string; title: string } | null> {
  if (base.mode !== "page" || base.pageId === null) {
    return null;
  }

  const page = await prisma.page.findFirst({
    where: {
      id: base.pageId,
      type: "PAGE",
      layout: pageLayouts.standard,
      ...publicPublicationWhere(now),
    },
    select: { slug: true, title: true },
  });

  return page ? { slug: page.slug, title: page.title } : null;
}

/**
 * Carousel, featured stories, with automatic sections kept free of repeats. Returns the ids shown
 * in the main sections so the base list and magazine sections can avoid them too.
 */
async function selectStorySections(
  settings: HomepageSettings,
  template: HomepageTemplate,
  now: Date,
) {
  const carouselShown =
    settings.carousel.enabled && settings.carousel.visibleOn[template];

  const carousel = carouselShown
    ? await selectCarousel({
        mode: settings.carousel.mode,
        ids: settings.carousel.contentIds,
        count: settings.carousel.slides,
        now,
      })
    : [];
  // Only posts take part in exclusion: a Page slide never hides a story from another section.
  const carouselPostIds = new Set(
    carousel.flatMap(({ id, slide }) => (slide.kind === "POST" ? [id] : [])),
  );

  const featuredManual = settings.featured.mode === "manual";

  const featured = settings.featured.enabled
    ? await selectStories({
        mode: settings.featured.mode,
        ids: settings.featured.postIds,
        count: featuredManual
          ? HOMEPAGE_LIMITS.featuredPicks
          : AUTOMATIC_FEATURED_COUNT,
        skip: featuredManual ? new Set() : carouselPostIds,
        now,
      })
    : [];
  // Stories shown by enabled sections; the base list leaves them out when exclusion is on.
  const shownInMain = new Set([
    ...carouselPostIds,
    ...featured.map(({ id }) => id),
  ]);

  return { carousel, featured, shownInMain };
}

async function selectTicker(postIds: string[], now: Date) {
  const summaries = await findPublishedPostSummaries({
    ids: postIds,
    take: postIds.length,
    now,
  });

  return summaries.map(({ summary }) => ({
    slug: summary.slug,
    title: summary.title,
  }));
}
