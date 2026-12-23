import { ArchivePager } from "@/components/public-content/archive/ArchivePager";
import { LoadMorePostList } from "@/components/public-content/archive/LoadMorePostList";
import { archivePageCount } from "@/lib/content/post-archive";
import { StoryCount, UiText } from "@/lib/i18n/client";

import styles from "./MagazineArchive.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { ArchiveProps } from "../types";

/** Archive heading: the type label, the bare name (or the title), and the story count when known. */
export function MagazineArchive(props: ArchiveProps) {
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
        template="magazine"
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

  return <MagazinePostCards posts={posts} />;
}
