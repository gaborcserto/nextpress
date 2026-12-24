import { homepageBaseInUseConflict } from "@nextpress/shared/api-contracts";
import { pageLayouts } from "@nextpress/shared/content";

import {
  requireContentWrite,
  type ContentActor,
} from "@/lib/auth/content-access";
import { deletePage } from "@/lib/repos";
import { isHomepageBaseSelected } from "@/lib/settings/homepage-settings.server";

import { listAdministrativeContent } from "./content-list.server";
import {
  createContentService,
  updateContentService,
} from "./content-mutations.server";
import { PageConflictError } from "./content.shared";

import type { ContentListFilters } from "@/lib/repos/page-queries";

export function createPageService(rawBody: unknown, actor: ContentActor) {
  return createContentService("PAGE", rawBody, actor);
}

export function updatePageService(
  id: string,
  rawBody: unknown,
  actor: ContentActor,
) {
  return updateContentService("PAGE", id, rawBody, actor);
}

/**
 * Delete page by id. Throws if not found.
 */
export async function deletePageService(
  id: string,
  actor: ContentActor,
): Promise<void> {
  const page = await requireContentWrite(id, actor, "PAGE", true);

  if (page.layout === pageLayouts.home) {
    throw new PageConflictError("Protected system pages cannot be deleted.");
  }

  if (await isHomepageBaseSelected(id)) {
    throw new PageConflictError(
      "This page is the Homepage base. Choose another base before deleting it.",
      homepageBaseInUseConflict,
    );
  }

  await deletePage(id, "PAGE", actor);
}

/**
 * List pages with pagination (for admin).
 */
export function listPagesService(
  page: number,
  limit: number,
  actor?: ContentActor | null,
  filters?: ContentListFilters,
) {
  return listAdministrativeContent({
    type: "PAGE",
    page,
    limit,
    actor,
    filters,
  });
}
