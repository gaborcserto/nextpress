import { prisma } from "@nextpress/db/src/client";

import { type ContentActor } from "@/lib/auth/content-access";
import { ContentVersionConflictError } from "@/lib/content-conflicts";
import { resolvedTaxonomies } from "@/lib/services/page-revisions.server";

import {
  createPageGallery,
  validateMediaSelection,
} from "./page-media-references";
import { createPage, updatePage } from "./page-persistence";
import { type PageTypeLiteral } from "./page-queries";
import { setTaxonomyLinks } from "./tagRepo";

import type { PageCreateInput, PageUpdateInput } from "@/lib/validation";

/** Taxonomy IDs of each type; an omitted list in an update leaves those links unchanged. */
export type TaxonomyAssignments = { tagIds?: string[]; categoryIds?: string[] };

/** Persist the content aggregate and its tag and category links in one transaction. */
export async function createPageWithTaxonomies(
  input: PageCreateInput & { authorId: string },
  assignments: Required<TaxonomyAssignments>,
  actor: ContentActor,
) {
  return prisma.$transaction(async (tx) => {
    await validateMediaSelection(tx, input, actor);
    const page = await createPage(input, tx, assignments);
    await setTaxonomyLinks(page.id, "TAG", assignments.tagIds, tx);
    await setTaxonomyLinks(page.id, "CATEGORY", assignments.categoryIds, tx);
    await createPageGallery(tx, page.id, input.galleryIds);

    return page;
  });
}

/**
 * Save an existing page aggregate. Gallery and taxonomy links are replaced only
 * when the request supplies them, and any stale version fails the whole save.
 */
export async function updatePageWithTaxonomies(
  target: { id: string; type: PageTypeLiteral; actor: ContentActor },
  input: PageUpdateInput,
  assignments: TaxonomyAssignments = {},
) {
  const { id, type, actor } = target;

  try {
    return await prisma.$transaction(async (tx) => {
      await validateMediaSelection(tx, input, actor, id);
      const taxonomies = await resolvedTaxonomies(tx, id, assignments);
      const page = await updatePage({ id, type, actor }, input, tx, taxonomies);

      if (input.galleryIds !== undefined) {
        await tx.pageMedia.deleteMany({ where: { pageId: id } });
        await createPageGallery(tx, id, input.galleryIds);
      }

      if (assignments.tagIds !== undefined) {
        await setTaxonomyLinks(page.id, "TAG", assignments.tagIds, tx);
      }

      if (assignments.categoryIds !== undefined) {
        await setTaxonomyLinks(
          page.id,
          "CATEGORY",
          assignments.categoryIds,
          tx,
        );
      }

      return page;
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      throw new ContentVersionConflictError();
    }

    throw error;
  }
}
