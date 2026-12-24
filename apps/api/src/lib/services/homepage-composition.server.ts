import "server-only";

import { Prisma } from "@nextpress/db/generated/prisma/client";
import { pageLayouts } from "@nextpress/shared/content";
import { type HomepageSettings } from "@nextpress/shared/homepage-settings";

import { publicPublicationWhere } from "@/lib/public/eligibility";
import {
  homepageCarouselContentWhere,
  homepageReferenceIds,
} from "@/lib/settings/homepage-settings.server";

/**
 * A draft may select stories that are not published yet: the editor offers published stories, but
 * the selection is stored with the page and filtered on every public read. Existence and type are
 * checked here, so a reference can never point at a missing or differently typed record. Each
 * caller decides how to report a missing reference.
 */
export async function homepageCompositionReferencesMissing(
  db: Prisma.TransactionClient,
  composition: HomepageSettings,
): Promise<boolean> {
  const { contentIds, postIds, categoryIds } =
    homepageReferenceIds(composition);
  const basePageId = composition.base.pageId;

  const [carouselContent, posts, categories, basePages] = await Promise.all([
    contentIds.length
      ? db.page.count({
          where: {
            AND: [{ id: { in: contentIds } }, homepageCarouselContentWhere],
          },
        })
      : 0,
    postIds.length
      ? db.page.count({ where: { id: { in: postIds }, type: "POST" } })
      : 0,
    categoryIds.length
      ? db.taxonomy.count({
          where: { id: { in: categoryIds }, type: "CATEGORY" },
        })
      : 0,
    basePageId
      ? db.page.count({
          where: {
            id: basePageId,
            type: "PAGE",
            layout: pageLayouts.standard,
          },
        })
      : 0,
  ]);

  return (
    carouselContent !== contentIds.length ||
    posts !== postIds.length ||
    categories !== categoryIds.length ||
    (basePageId !== null && basePages !== 1)
  );
}

export type HomepageReferenceRemoval = {
  kind: "story" | "category" | "basePage";
  id: string;
};

/**
 * What a published Homepage may keep: stories and carousel pages that are publicly visible, posts
 * that are published for featured and ticker use, categories that still exist, and a base page that
 * is a published standard page. Anything else is removed. A base page that is no longer available
 * falls back to the latest stories, as the public resolver shows it.
 */
export async function withPublicReferences(
  db: Prisma.TransactionClient,
  composition: HomepageSettings,
  now: Date,
): Promise<{
  composition: HomepageSettings;
  removed: HomepageReferenceRemoval[];
}> {
  const { contentIds, postIds, categoryIds } =
    homepageReferenceIds(composition);
  const basePageId = composition.base.pageId;
  const publication = publicPublicationWhere(now);

  const [content, posts, categories, basePage] = await Promise.all([
    contentIds.length
      ? db.page.findMany({
          where: {
            AND: [
              { id: { in: contentIds } },
              homepageCarouselContentWhere,
              publication,
            ],
          },
          select: { id: true },
        })
      : [],
    postIds.length
      ? db.page.findMany({
          where: { id: { in: postIds }, type: "POST", ...publication },
          select: { id: true },
        })
      : [],
    categoryIds.length
      ? db.taxonomy.findMany({
          where: { id: { in: categoryIds }, type: "CATEGORY" },
          select: { id: true },
        })
      : [],
    basePageId
      ? db.page.findFirst({
          where: {
            id: basePageId,
            type: "PAGE",
            layout: pageLayouts.standard,
            ...publication,
          },
          select: { id: true },
        })
      : null,
  ]);

  const keptContent = new Set(content.map(({ id }) => id));
  const keptPosts = new Set(posts.map(({ id }) => id));
  const keptCategories = new Set(categories.map(({ id }) => id));
  const keepBase = basePage !== null;

  const removed: HomepageReferenceRemoval[] = [
    ...contentIds
      .filter((id) => !keptContent.has(id))
      .map((id) => ({ kind: "story" as const, id })),
    ...postIds
      .filter((id) => !keptPosts.has(id))
      .map((id) => ({ kind: "story" as const, id })),
    ...categoryIds
      .filter((id) => !keptCategories.has(id))
      .map((id) => ({ kind: "category" as const, id })),
    ...(basePageId !== null && !keepBase
      ? [{ kind: "basePage" as const, id: basePageId }]
      : []),
  ];

  return {
    composition: {
      ...composition,
      base: keepBase
        ? composition.base
        : { mode: "latest", pageId: null, latest: composition.base.latest },
      carousel: {
        ...composition.carousel,
        contentIds: composition.carousel.contentIds.filter((id) =>
          keptContent.has(id),
        ),
      },
      featured: {
        ...composition.featured,
        postIds: composition.featured.postIds.filter((id) => keptPosts.has(id)),
      },
      ticker: {
        ...composition.ticker,
        postIds: composition.ticker.postIds.filter((id) => keptPosts.has(id)),
      },
      categories: {
        ...composition.categories,
        categoryIds: composition.categories.categoryIds.filter((id) =>
          keptCategories.has(id),
        ),
      },
    },
    removed,
  };
}

/** Prisma needs an explicit marker to store SQL NULL in a Json column. */
export function homepageCompositionJson(
  composition: Prisma.JsonValue | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return composition === null || composition === undefined
    ? Prisma.DbNull
    : (composition as Prisma.InputJsonValue);
}

/**
 * What a Homepage publish removed, as the editors report it: removed stories and categories count
 * together, and a removed base page means the Homepage falls back to the latest stories.
 */
export function homepagePublicationNotice(removed: HomepageReferenceRemoval[]) {
  return {
    removedReferences: removed.filter(({ kind }) => kind !== "basePage").length,
    baseFellBack: removed.some(({ kind }) => kind === "basePage"),
  };
}

/** The composition a Homepage publish stores, with the notice that explains what was removed. */
export async function publicHomepageComposition(
  db: Prisma.TransactionClient,
  composition: HomepageSettings,
  now: Date,
) {
  const { composition: publicComposition, removed } =
    await withPublicReferences(db, composition, now);

  return {
    composition: publicComposition,
    homepagePublication: homepagePublicationNotice(removed),
  };
}
