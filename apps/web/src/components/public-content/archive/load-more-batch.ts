import { getNextPostBatch } from "@/app/posts/actions";

import type { PublicPostSummary } from "@/lib/content/public-content.server";
import type { PreviewArchiveNavigation } from "@/templates/types";

type BatchSource = {
  previewNavigation?: PreviewArchiveNavigation;
  pageSlug?: string;
};

// The next batch comes from the preview navigation, the page's own listing, or the default archive.
export function fetchPostBatch(
  nextPage: number,
  { previewNavigation, pageSlug }: BatchSource,
) {
  if (previewNavigation) {
    return previewNavigation.loadPage(nextPage);
  }

  return pageSlug
    ? getNextPostBatch(nextPage, pageSlug)
    : getNextPostBatch(nextPage);
}

// Appends only stories not already shown, so a repeated batch never duplicates a card.
export function appendNewPosts(
  current: PublicPostSummary[],
  incoming: PublicPostSummary[],
) {
  const knownSlugs = new Set(current.map(({ slug }) => slug));

  return [...current, ...incoming.filter(({ slug }) => !knownSlugs.has(slug))];
}
