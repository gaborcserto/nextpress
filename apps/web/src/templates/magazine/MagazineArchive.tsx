import { ArchivePageLink } from "@/components/public-content/archive/ArchivePageLink";
import { LoadMorePostList } from "@/components/public-content/archive/LoadMorePostList";
import { PostArchivePagination } from "@/components/public-content/archive/PostArchivePagination";
import { archivePageCount, getMaxPostsPage } from "@/lib/content/post-archive";
import { StoryCount, UiText } from "@/lib/i18n/client";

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
  total,
  postsPerPage,
  listingMode,
  previewNavigation,
}: ArchiveProps) {
  // The exact total comes from the API; without it, only the previous and next links are offered.
  const totalPages =
    total === undefined ? undefined : archivePageCount(total, postsPerPage);
  const showPagination =
    listingMode === "PAGINATION" &&
    posts.length > 0 &&
    (totalPages === undefined ? page > 1 || hasMore : totalPages > 1);

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
        <h1 className={styles.title}>
          {name ?? title ?? <UiText id="navigation.posts" />}
        </h1>
        {total !== undefined && total > 0 ? (
          <p className={styles.count}>
            <StoryCount count={total} />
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
            totalPages={totalPages}
            previewNavigation={previewNavigation}
          >
            {totalPages === undefined &&
            hasMore &&
            page < getMaxPostsPage(postsPerPage) ? (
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
