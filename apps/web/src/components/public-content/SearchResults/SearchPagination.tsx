import { searchHref } from "@/lib/content/search";
import { LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./SearchResults.module.css";

import type { createTranslations, getMessages } from "@/lib/i18n/messages";
import type { SearchProps } from "@/templates/types";

// Previous and next pages of the result set; the current page is announced to assistive technology.
export function SearchPagination({
  query,
  pages,
  search,
  text,
}: {
  query: SearchProps["query"];
  pages: number;
  search: ReturnType<typeof createTranslations<"search">>;
  text: ReturnType<typeof getMessages>;
}) {
  return (
    <nav className={styles.pagination} aria-label={search("pagination")}>
      {query.page > 1 ? (
        <Link href={searchHref(query, query.page - 1)}>
          {text["pagination.previous"]}
        </Link>
      ) : (
        <span />
      )}
      <p>
        {text["pagination.page"]} <span aria-current="page">{query.page}</span>
      </p>
      {query.page < pages ? (
        <Link href={searchHref(query, query.page + 1)}>
          {text["pagination.next"]}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
