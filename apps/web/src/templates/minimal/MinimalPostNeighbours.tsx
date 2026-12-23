import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";

import type { PostProps } from "../types";

// Previous and next stories, in the order the archive lists them.
export function MinimalPostNeighbours({
  neighbours,
}: {
  neighbours: NonNullable<PostProps["neighbours"]>;
}) {
  return (
    <UiNav label="accessibility.postNavigation">
      <div className={styles.postNav}>
        {neighbours.newer ? (
          <Link
            className={styles.neighbour}
            href={publicContentPath("POST", neighbours.newer.slug)}
            rel="prev"
          >
            <span className={styles.neighbourLabel}>
              ← <UiText id="reader.newer" />
            </span>
            <span className={styles.neighbourTitle}>
              {neighbours.newer.title}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {neighbours.older ? (
          <Link
            className={`${styles.neighbour} ${styles.neighbourNext}`}
            href={publicContentPath("POST", neighbours.older.slug)}
            rel="next"
          >
            <span className={styles.neighbourLabel}>
              <UiText id="reader.older" /> →
            </span>
            <span className={styles.neighbourTitle}>
              {neighbours.older.title}
            </span>
          </Link>
        ) : null}
      </div>
    </UiNav>
  );
}
