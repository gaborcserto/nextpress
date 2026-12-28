import {
  homepageBaseInUseConflict,
  protectedHomepageStatusConflict,
  protectedSystemPageConflict,
} from "@nextpress/shared/api-contracts";
import { pageLayouts } from "@nextpress/shared/content";

import {
  contentWriteWhere,
  requireContentWrite,
  type ContentActor,
} from "@/lib/auth/content-access";
import {
  createPageWithTaxonomies,
  updatePageWithTaxonomies,
} from "@/lib/repos/page-aggregate";
import { validateTaxonomyIds } from "@/lib/repos/tagRepo";
import { isHomepageBaseSelected } from "@/lib/settings/homepage-settings.server";

import {
  validateCreateBody,
  PageConflictError,
  validateUpdateBody,
  validatePublicationFields,
  runWithContentConflictHandling,
  PageValidationError,
} from "./content.shared";

async function validateListingFilter(
  kind: "PAGE" | "POST",
  layout: string | undefined,
  id: string | null | undefined,
) {
  if (id === undefined) {
    return;
  }

  if (kind !== "PAGE" || layout !== pageLayouts.posts) {
    throw new PageValidationError([
      {
        path: "listingTaxonomyId",
        message: "Only Posts pages can set a listing tag",
      },
    ]);
  }

  if (id !== null) {
    await validateTaxonomyIds([id], "TAG");
  }
}

/**
 * Create content with tags using the shared mutation contract.
 */
export async function createContentService(
  kind: "PAGE" | "POST",
  rawBody: unknown,
  actor: ContentActor,
) {
  contentWriteWhere(actor);
  const parsed = validateCreateBody(rawBody);

  if (parsed.type !== kind) {
    throw new PageValidationError([
      { path: "type", message: "Content type does not match endpoint" },
    ]);
  }

  assertHomepageLayoutAssignable(kind, undefined, parsed.layout);
  await validateListingFilter(kind, parsed.layout, parsed.listingTaxonomyId);
  validateGallery(kind, parsed.layout, parsed.galleryIds);
  await validateTaxonomyIds(parsed.tagIds, "TAG");
  await validateTaxonomyIds(parsed.categoryIds, "CATEGORY");
  const { tagIds, categoryIds, ...pageData } = parsed;

  const created = await runWithContentConflictHandling(() =>
    createPageWithTaxonomies(
      {
        ...pageData,
        type: kind,
        authorId: actor.id,
      },
      { tagIds, categoryIds },
      actor,
    ),
  );

  return created;
}

/**
 * Update content after checking endpoint kind and write access.
 */
export async function updateContentService(
  kind: "PAGE" | "POST",
  id: string,
  rawBody: unknown,
  actor: ContentActor,
) {
  const current = await requireContentWrite(id, actor, kind);
  const parsed = validateUpdateBody(rawBody);

  if (parsed.type && parsed.type !== kind) {
    throw new PageValidationError([
      { path: "type", message: "Content type cannot be changed" },
    ]);
  }

  if (
    kind === "PAGE" &&
    current.layout === pageLayouts.home &&
    parsed.status === "DRAFT"
  ) {
    throw new PageConflictError(
      "The Homepage cannot be moved to draft.",
      protectedHomepageStatusConflict,
    );
  }

  if (
    kind === "PAGE" &&
    current.layout === pageLayouts.home &&
    parsed.layout !== undefined &&
    parsed.layout !== pageLayouts.home
  ) {
    throw new PageConflictError(
      "The Homepage cannot change its page type.",
      protectedSystemPageConflict,
    );
  }

  if (parsed.status === "PUBLISHED") {
    validatePublicationFields({
      title: parsed.title ?? current.title,
      slug: parsed.slug ?? current.slug,
    });
  }

  if (
    kind === "PAGE" &&
    parsed.layout !== undefined &&
    parsed.layout !== current.layout &&
    (await isHomepageBaseSelected(id))
  ) {
    throw new PageConflictError(
      "This page is the Homepage base. Choose another base before changing its type.",
      homepageBaseInUseConflict,
    );
  }

  assertHomepageLayoutAssignable(kind, current.layout, parsed.layout);
  await validateListingFilter(
    kind,
    parsed.layout ?? current.layout,
    parsed.listingTaxonomyId,
  );
  validateGallery(kind, parsed.layout ?? current.layout, parsed.galleryIds);

  if (parsed.tagIds) {
    await validateTaxonomyIds(parsed.tagIds, "TAG");
  }

  if (parsed.categoryIds) {
    await validateTaxonomyIds(parsed.categoryIds, "CATEGORY");
  }

  const { tagIds, categoryIds, ...pageData } = parsed;

  const updated = await runWithContentConflictHandling(() =>
    updatePageWithTaxonomies({ id, type: kind, actor }, pageData, {
      tagIds,
      categoryIds,
    }),
  );

  return updated;
}

/**
 * The Homepage is a system record created during installation. No create or update may assign
 * the Homepage layout to a page that does not already hold it, even when no Homepage exists yet.
 */
function assertHomepageLayoutAssignable(
  kind: "PAGE" | "POST",
  currentLayout: string | undefined,
  nextLayout: string | undefined,
) {
  if (
    kind !== "PAGE" ||
    nextLayout !== pageLayouts.home ||
    currentLayout === pageLayouts.home
  ) {
    return;
  }

  throw new PageConflictError(
    "The Homepage is created during installation and cannot be assigned to another page.",
    protectedSystemPageConflict,
  );
}

function validateGallery(
  kind: "PAGE" | "POST",
  layout: string | undefined,
  galleryIds?: string[],
) {
  if (
    galleryIds !== undefined &&
    (kind !== "PAGE" || layout !== pageLayouts.gallery)
  ) {
    throw new PageValidationError([
      {
        path: "galleryIds",
        message: "Only Gallery pages can set gallery images",
      },
    ]);
  }
}
