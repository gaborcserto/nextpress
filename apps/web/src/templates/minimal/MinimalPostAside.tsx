import { publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link, LocalizedDate, UiText } from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";

import type { ArticleOutline } from "@/lib/content/article-outline";

import type { PostProps } from "../types";

type Post = PostProps["content"];
type Category = Post["taxonomies"][number];

// The reader's side panel: publication date, reading time, category and the table of contents.
export function MinimalPostAside({
  post,
  outline,
  category,
}: {
  post: Post;
  outline: ArticleOutline;
  category: Category | undefined;
}) {
  return (
    <aside className={styles.aside} aria-labelledby="reader-details">
      <ReaderFacts post={post} outline={outline} category={category} />
      {outline.entries.length > 0 ? <ReaderContents outline={outline} /> : null}
    </aside>
  );
}

function ReaderFacts({
  post,
  outline,
  category,
}: {
  post: Post;
  outline: ArticleOutline;
  category: Category | undefined;
}) {
  return (
    <section className={styles.facts}>
      <h2 id="reader-details" className={styles.asideTitle}>
        <UiText id="reader.details" />
      </h2>
      <dl>
        {post.publishedAt ? (
          <>
            <dt>
              <UiText id="reader.published" />
            </dt>
            <dd>
              <LocalizedDate value={post.publishedAt} />
            </dd>
          </>
        ) : null}
        {outline.minutes ? (
          <>
            <dt>
              <UiText id="reader.readingTime" />
            </dt>
            <dd>
              {outline.minutes} <UiText id="reader.minutes" />
            </dd>
          </>
        ) : null}
        {category ? (
          <>
            <dt>
              <UiText id="taxonomy.category" />
            </dt>
            <dd>
              <Link href={publicTaxonomyPath("CATEGORY", category.slug)}>
                {category.name}
              </Link>
            </dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}

function ReaderContents({ outline }: { outline: ArticleOutline }) {
  return (
    <nav className={styles.contents} aria-labelledby="reader-contents">
      <h2 id="reader-contents" className={styles.asideTitle}>
        <UiText id="reader.contents" />
      </h2>
      <ol>
        {outline.entries.map((entry) => (
          <li key={entry.id} data-level={entry.level}>
            <a href={`#${entry.id}`}>{entry.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
