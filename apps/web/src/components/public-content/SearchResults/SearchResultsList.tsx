import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, LocalizedDate } from "@/lib/i18n/client";

import styles from "./SearchResults.module.css";

import type { createTranslations } from "@/lib/i18n/messages";
import type { SearchProps } from "@/templates/types";

// The ranked results: title, kind and date, summary, and the taxonomies of posts.
export function SearchResultsList({
  results,
  search,
}: {
  results: SearchProps["data"]["results"];
  search: ReturnType<typeof createTranslations<"search">>;
}) {
  return (
    <ol className={styles.results}>
      {results.map((item) => (
        <li key={item.slug} className={styles.result}>
          <h2 className={styles.resultTitle}>
            <Link href={publicContentPath(item.type, item.slug)}>
              {item.title}
            </Link>
          </h2>
          <p className={styles.resultMeta}>
            {item.type === "POST" ? search("posts") : search("pages")} ·{" "}
            <LocalizedDate value={item.publishedAt} />
          </p>
          {item.summary ? (
            <p className={styles.summary}>{item.summary}</p>
          ) : null}
          {item.type === "POST" ? (
            <PostTaxonomies taxonomies={item.taxonomies} />
          ) : null}
        </li>
      ))}
    </ol>
  );
}
