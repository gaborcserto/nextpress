import { useState } from "react";

import { getMaxPostsPage } from "@/lib/content/post-archive";

import { appendNewPosts } from "./load-more-batch";

import type { PublicPostSummary } from "@/lib/content/public-content.server";

type BatchOptions = {
  initialPosts: PublicPostSummary[];
  initialPage: number;
  initialHasMore: boolean;
  postsPerPage: number;
};

// The stories shown so far and the page they reached. Each loaded batch extends them.
export function useArchiveBatches({
  initialPosts,
  initialPage,
  initialHasMore,
  postsPerPage,
}: BatchOptions) {
  const [posts, setPosts] = useState(initialPosts);
  const [page, setPage] = useState(initialPage);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const nextPage = page + 1;
  const maxPage = getMaxPostsPage(postsPerPage);

  function append(batch: { posts: PublicPostSummary[]; hasMore: boolean }) {
    setPosts((current) => appendNewPosts(current, batch.posts));
    setPage(nextPage);
    setHasMore(batch.hasMore);
  }

  return {
    posts,
    page,
    hasMore,
    nextPage,
    maxPage,
    canLoadMore: hasMore && nextPage <= maxPage,
    append,
  };
}
