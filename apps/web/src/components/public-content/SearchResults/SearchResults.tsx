import { pluralCategory } from "@nextpress/shared/i18n";

import { createTranslations, getMessages } from "@/lib/i18n/messages";
import { localizedHref } from "@/lib/i18n/routing";
import { getLocale } from "@/lib/i18n/server";

import { SearchFilters } from "./SearchFilters";
import { SearchPagination } from "./SearchPagination";
import styles from "./SearchResults.module.css";
import { SearchResultsList } from "./SearchResultsList";

import type { SearchProps } from "@/templates/types";

/** Search form, results and pagination. Templates supply the page heading around it. */
export async function SearchResults({ query, data }: SearchProps) {
  const locale = await getLocale();
  const text = getMessages(locale);
  const search = createTranslations(locale, "search");
  const pages = Math.min(100, Math.ceil(data.total / 10));

  return (
    <>
      <SearchFilters
        query={query}
        data={data}
        search={search}
        action={localizedHref("/search", locale)}
      />
      <p className={styles.count}>
        {query.q
          ? search(
              pluralCategory(locale, data.total) === "one"
                ? "countOne"
                : "count",
              {
                count: new Intl.NumberFormat(locale).format(data.total),
              },
            )
          : search("empty")}
      </p>
      {query.q && data.results.length === 0 ? (
        <p className={styles.count}>{search("noResults")}</p>
      ) : null}
      <SearchResultsList results={data.results} search={search} />
      {query.q && (query.page > 1 || pages > 1) ? (
        <SearchPagination
          query={query}
          pages={pages}
          search={search}
          text={text}
        />
      ) : null}
    </>
  );
}
