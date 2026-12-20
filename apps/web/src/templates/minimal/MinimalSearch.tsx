import { SearchResults } from "@/components/public-content/SearchResults";
import { createTranslations } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

import styles from "./MinimalSearch.module.css";

import type { SearchProps } from "../types";

export async function MinimalSearch({ query, data }: SearchProps) {
  const search = createTranslations(await getLocale(), "search");

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <h1 className={styles.title}>{search("results")}</h1>
      </header>
      <SearchResults query={query} data={data} />
    </div>
  );
}
