import { ArchivePager } from "@/components/public-content/archive/ArchivePager";
import { LoadMorePostList } from "@/components/public-content/archive/LoadMorePostList";
import { archivePageCount } from "@/lib/content/post-archive";
import { StoryCount, UiText } from "@/lib/i18n/client";

import styles from "./MinimalArchive.module.css";
import { MinimalPostCards } from "./MinimalStory";

import type { ArchiveProps } from "../types";

// The archive list: its heading and count, the stories, and paging. Load-more and numbered
// pagination are chosen by the site's listing mode.
export function MinimalArchive(props: ArchiveProps) {
  const {
    posts,
    page,
    hasMore,
    total,
    postsPerPage,
    listingMode,
    previewNavigation,
    basePath = "/posts",
  } = props;
  // The exact total comes from the API; without it, only the previous and next links are offered.
  const totalPages =
    total === undefined ? undefined : archivePageCount(total, postsPerPage);
  const showPagination =
    listingMode === "PAGINATION" &&
    posts.length > 0 &&
    (totalPages === undefined ? page > 1 || hasMore : totalPages > 1);

  return (
    <div className={styles.wrap}>
      <ArchiveHead {...props} />
      <ArchiveListing {...props} basePath={basePath} />
      {showPagination ? (
        <ArchivePager
          className={styles.pagination}
          basePath={basePath}
          page={page}
          totalPages={totalPages}
          hasMore={hasMore}
          postsPerPage={postsPerPage}
          previewNavigation={previewNavigation}
        />
      ) : null}
    </div>
  );
}

function ArchiveHead({ title, kicker, name, total, children }: ArchiveProps) {
  return (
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
  );
}

function ArchiveListing({
  basePath,
  pageSlug,
  posts,
  page,
  hasMore,
  postsPerPage,
  listingMode,
  previewNavigation,
}: ArchiveProps & { basePath: string }) {
  if (listingMode === "LOAD_MORE" && posts.length > 0) {
    return (
      <LoadMorePostList
        key={`${page}:${posts.map(({ slug }) => slug).join(",")}`}
        template="minimal"
        basePath={basePath}
        pageSlug={pageSlug}
        posts={posts}
        page={page}
        hasMore={hasMore}
        postsPerPage={postsPerPage}
        previewNavigation={previewNavigation}
      />
    );
  }

  return <MinimalPostCards posts={posts} />;
}
