import "server-only";

import { Prisma } from "@nextpress/db/generated/prisma/client";
import { type HomepageSettings } from "@nextpress/shared/homepage-settings";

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

  const [carouselContent, posts, categories] = await Promise.all([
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
  ]);

  return (
    carouselContent !== contentIds.length ||
    posts !== postIds.length ||
    categories !== categoryIds.length
  );
}

/** Prisma needs an explicit marker to store SQL NULL in a Json column. */
export function homepageCompositionJson(
  composition: Prisma.JsonValue | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return composition === null || composition === undefined
    ? Prisma.DbNull
    : (composition as Prisma.InputJsonValue);
}
