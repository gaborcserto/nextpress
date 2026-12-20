import { TagLinks } from "@/components/public-content/TagLinks";
import { getMaxPostsPage } from "@/lib/content/post-archive";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./TagIndex.module.css";

import type { TagIndexProps } from "@/templates/types";

/** Tag cloud with its pagination. Templates supply the page heading around it. */
export function TagIndex({ tags, hasMore, page, tagsPerPage }: TagIndexProps) {
  if (tags.length === 0) {
    return (
      <p className={styles.empty}>
        <UiText id="taxonomy.emptyTags" />
      </p>
    );
  }

  return (
    <>
      <div className={styles.cloud}>
        <TagLinks tags={tags} />
      </div>
      {page > 1 || hasMore ? (
        <UiNav
          className={styles.pagination}
          label="accessibility.tagIndexPages"
        >
          {page > 1 ? (
            <Link href={page === 2 ? "/tags" : `/tags?page=${page - 1}`}>
              <UiText id="pagination.previous" />
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
          <p>
            <UiText id="pagination.page" />{" "}
            <span aria-current="page">{page}</span>
          </p>
          {hasMore && page < getMaxPostsPage(tagsPerPage) ? (
            <Link href={`/tags?page=${page + 1}`}>
              <UiText id="pagination.next" />
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
        </UiNav>
      ) : null}
    </>
  );
}
