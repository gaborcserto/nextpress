import { ArchivePageLink } from "@/components/public-content/archive/ArchivePageLink";
import { LoadMorePostList } from "@/components/public-content/archive/LoadMorePostList";
import { PostArchivePagination } from "@/components/public-content/archive/PostArchivePagination";
import { getMaxPostsPage } from "@/lib/content/post-archive";
import { UiText } from "@/lib/i18n/client";

import styles from "./MagazineArchive.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { ArchiveProps } from "../types";

export function MagazineArchive({
  title,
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

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <div className={styles.sectionHead}>
          <h1 className={styles.title}>
            {title ?? <UiText id="navigation.posts" />}
          </h1>
        </div>
        {children}
      </header>
      <section className={styles.section} aria-labelledby="archive-list-title">
        <h2 id="archive-list-title" className={styles.listTitle}>
          <UiText id="posts.published" />
        </h2>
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
      </section>
      {showPagination ? (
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
      ) : null}
    </div>
  );
}
