import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import { RichContent } from "@/components/RichContent";
import { publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";

import type { PostProps } from "../types";

// Kicker, title and lead of the article: category, editorial label, headline, and the introduction.
export function MinimalPostHeader({
  post,
  category,
}: {
  post: PostProps["content"];
  category: PostProps["content"]["taxonomies"][number] | undefined;
}) {
  return (
    <header className={styles.header}>
      {category ? (
        <Link
          className={styles.kicker}
          href={publicTaxonomyPath("CATEGORY", category.slug)}
        >
          {category.name}
        </Link>
      ) : null}
      <EditorialLabel label={post.editorialLabel} className={styles.kicker} />
      <h1 className={styles.title}>{post.title}</h1>
      {post.intro ? (
        <RichContent content={post.intro} className={styles.lead} />
      ) : post.summary ? (
        <p className={styles.lead}>{post.summary}</p>
      ) : null}
    </header>
  );
}
