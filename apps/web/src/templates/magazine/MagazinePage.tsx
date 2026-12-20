import { PostCover } from "@/components/public-content/PostCover";
import { RichContent } from "@/components/RichContent";
import { LocalizedDate } from "@/lib/i18n/client";

import styles from "./MagazineArticle.module.css";

import type { DetailProps } from "../types";

/** Standard pages and gallery pages. Galleries widen the column for their masonry grid. */
export function MagazinePage({ content: page, children }: DetailProps) {
  return (
    <div className={styles.wrap}>
      <article
        className={page.pageType === "gallery" ? styles.wide : styles.article}
      >
        <header className={styles.header}>
          <h1 className={styles.title}>{page.title}</h1>
          {page.summary ? <p className={styles.lead}>{page.summary}</p> : null}
          {page.publishedAt ? (
            <p className={styles.meta}>
              <LocalizedDate value={page.publishedAt} />
            </p>
          ) : null}
        </header>
        <PostCover
          cover={page.cover}
          title={page.title}
          eager
          className={styles.cover}
        />
        <RichContent content={page.content} className={styles.prose} />
        {children}
      </article>
    </div>
  );
}
