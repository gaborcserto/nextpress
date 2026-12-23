import { useRef } from "react";

import { localizedHref } from "@/lib/i18n/routing";

import { useArchiveBatches } from "./use-archive-batches";
import { useArchiveEnhancement } from "./use-archive-enhancement";
import { useLoadMoreAction } from "./use-load-more-action";

import type { PublicPostSummary } from "@/lib/content/public-content.server";
import type { useLocale } from "@/lib/i18n/client";
import type { PreviewArchiveNavigation } from "@/templates/types";

type LoadMoreOptions = {
  initialPosts: PublicPostSummary[];
  initialPage: number;
  initialHasMore: boolean;
  postsPerPage: number;
  locale: ReturnType<typeof useLocale>;
  basePath: string;
  pageSlug?: string;
  previewNavigation?: PreviewArchiveNavigation;
  loadError: string;
};

// Load-more archive state: the stories shown so far, progressive enhancement, and the load action.
export function useLoadMorePosts({
  locale,
  basePath,
  pageSlug,
  previewNavigation,
  loadError,
  ...initial
}: LoadMoreOptions) {
  const batches = useArchiveBatches(initial);
  const { enhanced, markEnhancementFailed } =
    useArchiveEnhancement(previewNavigation);
  const navigationRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const action = useLoadMoreAction({
    batches,
    markEnhancementFailed,
    locale,
    fallbackHref: localizedHref(`${basePath}?page=${batches.nextPage}`, locale),
    pageSlug,
    previewNavigation,
    loadError,
    buttonRef,
    navigationRef,
  });

  return {
    posts: batches.posts,
    page: batches.page,
    hasMore: batches.hasMore,
    enhanced,
    ...action,
    nextPage: batches.nextPage,
    canLoadMore: batches.canLoadMore,
    navigationRef,
    buttonRef,
  };
}
