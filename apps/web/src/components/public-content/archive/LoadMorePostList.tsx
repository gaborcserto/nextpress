"use client";

import { useLocale, useMessages } from "@/lib/i18n/client";
import { postCardsByTemplate } from "@/templates/post-cards";

import { LoadMorePager } from "./LoadMorePager";
import { LoadMoreStatus } from "./LoadMoreStatus";
import { useLoadMorePosts } from "./use-load-more-posts";

import type { PublicPostSummary } from "@/lib/content/public-content.server";
import type {
  PreviewArchiveNavigation,
  WebsiteTemplateId,
} from "@/templates/types";

export function LoadMorePostList({
  posts: initialPosts,
  page: initialPage,
  hasMore: initialHasMore,
  postsPerPage,
  template,
  basePath = "/posts",
  pageSlug,
  previewNavigation,
}: {
  posts: PublicPostSummary[];
  page: number;
  hasMore: boolean;
  postsPerPage: number;
  template: WebsiteTemplateId;
  basePath?: string;
  pageSlug?: string;
  previewNavigation?: PreviewArchiveNavigation;
}) {
  const text = useMessages();
  const Cards = postCardsByTemplate[template];
  const locale = useLocale();
  const list = useLoadMorePosts({
    initialPosts,
    initialPage,
    initialHasMore,
    postsPerPage,
    locale,
    basePath,
    pageSlug,
    previewNavigation,
    loadError: text["posts.loadError"],
  });

  return (
    <>
      <Cards posts={list.posts} />
      {list.posts.length > 0 && (list.page > 1 || list.hasMore) ? (
        <LoadMorePager
          navigationRef={list.navigationRef}
          basePath={basePath}
          page={list.page}
          previewNavigation={previewNavigation}
          control={{
            canLoadMore: list.canLoadMore,
            enhanced: list.enhanced,
            loading: list.loading,
            nextPage: list.nextPage,
            buttonRef: list.buttonRef,
            onLoad: () => void list.loadMore(),
            text,
          }}
        />
      ) : null}
      <LoadMoreStatus message={list.message} error={list.error} />
    </>
  );
}
