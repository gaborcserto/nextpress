import { ArchivePageLink } from "@/components/public-content/archive/ArchivePageLink";
import { LoadMorePostList } from "@/components/public-content/archive/LoadMorePostList";
import { PostArchivePagination } from "@/components/public-content/archive/PostArchivePagination";
import { getMaxPostsPage, knownArchiveTotal } from "@/lib/content/post-archive";
import { UiText } from "@/lib/i18n/client";

import styles from "./MagazineArchive.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { ArchiveProps } from "../types";

/** Archive heading: the type label, the bare name (or the title), and the story count when known. */
export function MagazineArchive({
  title,
  kicker,
  name,
  basePath = "/posts",
  pageSlug,
  children,
  posts,
  page,
  hasMore,
  postsPerPage,
  listingMode,
  previewNavigation,
}: ArchiveProps) {
  const showPagination =
    listingMode === "PAGINATION" && posts.length > 0 && (page > 1 || hasMore);
  const total =
    listingMode === "PAGINATION"
      ? knownArchiveTotal({ page, hasMore, postsPerPage, count: posts.length })
      : null;

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
        <h1 className={styles.title}>
          {name ?? title ?? <UiText id="navigation.posts" />}
        </h1>
        {total !== null && total > 0 ? (
          <p className={styles.count}>
            {total} <UiText id="posts.storyCount" />
          </p>
        ) : null}
        {children}
      </header>
      {listingMode === "LOAD_MORE" && posts.length > 0 ? (
        <LoadMorePostList
          key={`${page}:${posts.map(({ slug }) => slug).join(",")}`}
          template="magazine"
          basePath={basePath}
          pageSlug={pageSlug}
          posts={posts}
          page={page}
          hasMore={hasMore}
          postsPerPage={postsPerPage}
          previewNavigation={previewNavigation}
        />
      ) : (
        <MagazinePostCards posts={posts} />
      )}
      {showPagination ? (
        <div className={styles.pagination}>
          <PostArchivePagination
            basePath={basePath}
            page={page}
            previewNavigation={previewNavigation}
          >
            {hasMore && page < getMaxPostsPage(postsPerPage) ? (
              <ArchivePageLink
                basePath={basePath}
                page={page + 1}
                label="pagination.next"
                previewNavigation={previewNavigation}
              />
            ) : (
              <span aria-hidden="true" />
            )}
          </PostArchivePagination>
        </div>
      ) : null}
    </div>
  );
}
