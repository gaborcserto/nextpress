import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import { RichContent } from "@/components/RichContent";
import { LocalizedDate, UiText } from "@/lib/i18n/client";

import styles from "./MagazineArticle.module.css";

import type { PostProps } from "../types";

// The article masthead: category, editorial label, headline, introduction, and the byline line.
export function MagazinePostHeader({
  post,
  minutes,
}: {
  post: PostProps["content"];
  minutes: number | null;
}) {
  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");

  return (
    <header className={styles.header}>
      {category ? <p className={styles.kicker}>{category.name}</p> : null}
      <EditorialLabel label={post.editorialLabel} className={styles.kicker} />
      <h1 className={styles.title}>{post.title}</h1>
      {post.intro ? (
        <RichContent content={post.intro} className={styles.lead} />
      ) : post.summary ? (
        <p className={styles.lead}>{post.summary}</p>
      ) : null}
      <p className={styles.meta}>
        {post.author ? (
          <span className={styles.author}>{post.author.name}</span>
        ) : null}
        {post.publishedAt ? <LocalizedDate value={post.publishedAt} /> : null}
        {minutes ? (
          <span>
            {minutes} <UiText id="posts.minutesRead" />
          </span>
        ) : null}
      </p>
    </header>
  );
}
