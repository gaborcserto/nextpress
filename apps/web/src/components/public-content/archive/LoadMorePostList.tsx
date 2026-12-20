"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { getNextPostBatch } from "@/app/posts/actions";
import { EditorialArrow } from "@/components/public-ui/EditorialArrow";
import { getMaxPostsPage } from "@/lib/content/post-archive";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { loadedMessage } from "@/lib/i18n/messages";
import { localizedHref } from "@/lib/i18n/routing";
import { postCardsByTemplate } from "@/templates/post-cards";

import styles from "./archive-navigation.module.css";
import { ArchivePageLink } from "./ArchivePageLink";
import { PostArchivePagination } from "./PostArchivePagination";

import type { PublicPostSummary } from "@/lib/content/public-content.server";
import type {
  PreviewArchiveNavigation,
  WebsiteTemplateId,
} from "@/templates/types";

// The server snapshot keeps progressive navigation available until hydration completes.
function subscribeToHydration() {
  return () => {};
}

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
  const navigationRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [posts, setPosts] = useState(initialPosts);
  const [page, setPage] = useState(initialPage);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const [enhancementFailed, setEnhancementFailed] = useState(false);
  const enhanced = hydrated && !enhancementFailed;
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (previewNavigation) {
      return;
    }

    const reloadFromArchiveUrl = () => window.location.reload();
    window.addEventListener("popstate", reloadFromArchiveUrl);

    return () => window.removeEventListener("popstate", reloadFromArchiveUrl);
  }, [previewNavigation]);

  const nextPage = page + 1;
  const maxPage = getMaxPostsPage(postsPerPage);
  const canLoadMore = hasMore && nextPage <= maxPage;
  const fallbackHref = localizedHref(`${basePath}?page=${nextPage}`, locale);

  const loadMore = async () => {
    if (loading || !canLoadMore) {
      return;
    }

    const startedWithButtonFocus = document.activeElement === buttonRef.current;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const batch = previewNavigation
        ? await previewNavigation.loadPage(nextPage)
        : pageSlug
          ? await getNextPostBatch(nextPage, pageSlug)
          : await getNextPostBatch(nextPage);

      if (!batch) {
        setEnhancementFailed(true);

        return;
      }

      setPosts((current) => {
        const knownSlugs = new Set(current.map(({ slug }) => slug));

        return [
          ...current,
          ...batch.posts.filter(({ slug }) => !knownSlugs.has(slug)),
        ];
      });
      setPage(nextPage);

      if (
        (!batch.hasMore || nextPage >= maxPage) &&
        startedWithButtonFocus &&
        (document.activeElement === buttonRef.current ||
          document.activeElement === document.body)
      ) {
        navigationRef.current?.focus();
      }

      setHasMore(batch.hasMore);

      if (!previewNavigation) {
        window.history.pushState(null, "", fallbackHref);
      }

      setMessage(loadedMessage(locale, batch.posts.length, nextPage));
    } catch {
      setError(text["posts.loadError"]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Cards posts={posts} />
      {posts.length > 0 && (page > 1 || hasMore) ? (
        <PostArchivePagination
          navRef={navigationRef}
          tabIndex={-1}
          basePath={basePath}
          page={page}
          previewNavigation={previewNavigation}
        >
          {canLoadMore && !enhanced && (
            <ArchivePageLink
              basePath={basePath}
              page={nextPage}
              label="pagination.next"
              previewNavigation={previewNavigation}
            />
          )}
          {canLoadMore && enhanced && (
            <button
              className={styles.loadMoreAction}
              ref={buttonRef}
              type="button"
              disabled={loading}
              aria-busy={loading}
              onClick={() => void loadMore()}
            >
              {loading ? text["posts.loading"] : text["posts.loadMore"]}
              <EditorialArrow />
            </button>
          )}
          {!canLoadMore && <span aria-hidden="true" />}
        </PostArchivePagination>
      ) : null}
      {message ? (
        <p className={styles.batchStatus} role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className={styles.batchError} role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
