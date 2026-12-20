import { SearchResults } from "@/components/public-content/SearchResults";
import { createTranslations } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

import styles from "./MagazineArchive.module.css";

import type { SearchProps } from "../types";

export async function MagazineSearch({ query, data }: SearchProps) {
  const search = createTranslations(await getLocale(), "search");

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <div className={styles.sectionHead}>
          <h1 className={styles.title}>{search("results")}</h1>
        </div>
      </header>
      <SearchResults query={query} data={data} />
    </div>
  );
}
