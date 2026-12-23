import { prisma } from "@nextpress/db/src/client";

import { type ContentActor } from "@/lib/auth/content-access";
import { ContentVersionConflictError } from "@/lib/content-conflicts";

import {
  createPageGallery,
  validateMediaSelection,
} from "./page-media-references";
import { createPage, updatePage } from "./page-persistence";
import { type PageTypeLiteral } from "./page-queries";
import { setTagsForPage } from "./tagRepo";

import type { PageCreateInput, PageUpdateInput } from "@/lib/validation";

/** Persist the content aggregate and TAG links in one transaction. */
export async function createPageWithTags(
  input: PageCreateInput & { authorId: string },
  tagIds: string[],
  actor: ContentActor,
) {
  return prisma.$transaction(async (tx) => {
    await validateMediaSelection(tx, input, actor);
    const page = await createPage(input, tx);
    await setTagsForPage(page.id, tagIds, tx);
    await createPageGallery(tx, page.id, input.galleryIds);

    return page;
  });
}

/**
 * Save an existing page aggregate. Gallery and tag links are replaced only
 * when the request supplies them, and any stale version fails the whole save.
 */
export async function updatePageWithTags(
  target: { id: string; type: PageTypeLiteral; actor: ContentActor },
  input: PageUpdateInput,
  tagIds?: string[],
) {
  const { id, type, actor } = target;

  try {
    return await prisma.$transaction(async (tx) => {
      await validateMediaSelection(tx, input, actor, id);
      const page = await updatePage({ id, type, actor }, input, tx);

      if (input.galleryIds !== undefined) {
        await tx.pageMedia.deleteMany({ where: { pageId: id } });
        await createPageGallery(tx, id, input.galleryIds);
      }

      if (tagIds !== undefined) {
        await setTagsForPage(page.id, tagIds, tx);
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
