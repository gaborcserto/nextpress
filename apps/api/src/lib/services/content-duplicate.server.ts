import { prisma } from "@nextpress/db";
import { pageLayouts } from "@nextpress/shared/content";
import { readPageDocument } from "@nextpress/shared/page-document";

import {
  ContentNotFoundError,
  requireContentWrite,
  type ContentActor,
} from "@/lib/auth/content-access";
import { getPageById, getTaxonomiesForPage } from "@/lib/repos";

import { createContentService } from "./content-mutations.server";
import { PageConflictError, isProtectedSystemPage } from "./content.shared";

const MAX_COPY_SLUG_ATTEMPTS = 50;

/**
 * Create a new DRAFT copy of a post or standard page. The copy gets a fresh
 * identity, unique slug and the duplicating actor as author. Revisions,
 * publication dates, menu placement and historical authorship are not copied.
 * Media stays referenced by id; no file is duplicated.
 */
export async function duplicateContentService(
  kind: "PAGE" | "POST",
  id: string,
  actor: ContentActor,
) {
  const current = await requireContentWrite(id, actor, kind);

  if (isProtectedSystemPage(current.layout)) {
    throw new PageConflictError(
      "Protected system pages cannot be duplicated.",
      "PROTECTED_SYSTEM_PAGE_IDENTITY",
    );
  }

  const source = await getPageById(id, { type: kind, actor });

  if (!source) {
    throw new ContentNotFoundError();
  }

  const structuredContent = source.pageDocument
    ? readPageDocument(source.pageDocument)
    : null;

  if (structuredContent && !structuredContent.supported) {
    throw new PageConflictError(
      "This structured content cannot be duplicated.",
      "UNSUPPORTED_STRUCTURED_CONTENT",
    );
  }

  const tags = await getTaxonomiesForPage(source.id, "TAG");
  const categories = await getTaxonomiesForPage(source.id, "CATEGORY");
  const slug = await availableCopySlug(source.slug);

  return createContentService(
    kind,
    copyInput({ kind, source, structuredContent, tags, categories, slug }),
    actor,
  );
}

/** A copy keeps the editorial content and structure, and resets identity, schedule and menu placement. */
function copyInput(input: {
  kind: "PAGE" | "POST";
  source: NonNullable<Awaited<ReturnType<typeof getPageById>>>;
  structuredContent: ReturnType<typeof readPageDocument> | null;
  tags: Awaited<ReturnType<typeof getTaxonomiesForPage>>;
  categories: Awaited<ReturnType<typeof getTaxonomiesForPage>>;
  slug: string;
}): Parameters<typeof createContentService>[1] {
  const { kind, source, structuredContent, tags, categories, slug } = input;

  return {
    type: kind,
    status: "DRAFT",
    slug,
    title: source.title,
    excerpt: source.excerpt,
    content: source.content,
    layout: source.layout,
    // Only post listing and gallery layouts accept these fields, so omit them otherwise.
    ...(source.listingTaxonomyId && {
      listingTaxonomyId: source.listingTaxonomyId,
    }),
    ...(source.layout === pageLayouts.gallery && {
      galleryIds: source.gallery.map(({ media }) => media.id),
    }),
    inHeaderMenu: false,
    inFooterMenu: false,
    publishedAt: null,
    coverId: source.coverId,
    ...(structuredContent?.document && {
      pageDocument: structuredContent.document,
    }),
    tagIds: tags.map(({ id: tagId }) => tagId),
    categoryIds: categories.map(({ id: categoryId }) => categoryId),
  };
}

async function availableCopySlug(sourceSlug: string) {
  for (let attempt = 1; attempt <= MAX_COPY_SLUG_ATTEMPTS; attempt += 1) {
    const candidate =
      attempt === 1 ? `${sourceSlug}-copy` : `${sourceSlug}-copy-${attempt}`;

    const taken = await prisma.page.findFirst({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!taken) {
      return candidate;
    }
  }

  throw new PageConflictError("No available slug for the copy");
}
