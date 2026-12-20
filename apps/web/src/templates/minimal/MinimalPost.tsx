import { pageMediaIds } from "@nextpress/shared/page-document";

import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import { PostCover } from "@/components/public-content/PostCover";
import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { ReaderClose } from "@/components/public-content/ReaderClose/ReaderClose";
import { RichContent } from "@/components/RichContent";
import { articleOutline } from "@/lib/content/article-outline";
import { publicContentPath, publicTaxonomyPath } from "@/lib/content/routes";
import {
  LocaleLink as Link,
  LocalizedDate,
  UiNav,
  UiText,
} from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";

import type { PostProps } from "../types";

/**
 * The article opens as a reader panel on its own route: details and contents beside the text, as
 * in the Minimal reference. Previous and next stories replace the list of more articles.
 */
export function MinimalPost({
  content: post,
  children,
  neighbours,
}: PostProps) {
  const coverAlreadyAuthored =
    post.pageDocument &&
    pageMediaIds(post.pageDocument).some(
      (id) => post.cover?.url === `/media/${id}`,
    );

  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");
  const outline = articleOutline(post.content);
  const hasNeighbours = Boolean(neighbours?.newer || neighbours?.older);

  return (
    <div className={styles.wrap}>
      <article className={styles.article} data-reader-panel>
        <ReaderClose href="/posts" className={styles.close}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          <span className="visually-hidden">
            <UiText id="reader.close" />
          </span>
        </ReaderClose>
        <div className={styles.grid}>
          <aside className={styles.aside} aria-labelledby="reader-details">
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
                      <Link
                        href={publicTaxonomyPath("CATEGORY", category.slug)}
                      >
                        {category.name}
                      </Link>
                    </dd>
                  </>
                ) : null}
              </dl>
            </section>
            {outline.entries.length > 0 ? (
              <nav
                className={styles.contents}
                aria-labelledby="reader-contents"
              >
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
            ) : null}
          </aside>
          <div className={styles.copy}>
            <header className={styles.header}>
              {category ? (
                <Link
                  className={styles.kicker}
                  href={publicTaxonomyPath("CATEGORY", category.slug)}
                >
                  {category.name}
                </Link>
              ) : null}
              <EditorialLabel
                label={post.editorialLabel}
                className={styles.kicker}
              />
              <h1 className={styles.title}>{post.title}</h1>
              {post.intro ? (
                <RichContent content={post.intro} className={styles.lead} />
              ) : post.summary ? (
                <p className={styles.lead}>{post.summary}</p>
              ) : null}
            </header>
            {coverAlreadyAuthored ? null : (
              <PostCover
                cover={post.cover}
                title={post.title}
                eager
                className={styles.cover}
              />
            )}
            <RichContent
              content={post.content}
              className={styles.prose}
              headingIds={outline.headingIds}
            />
            {children}
            <footer className={styles.footer}>
              <PostTaxonomies taxonomies={post.taxonomies} />
            </footer>
            {post.author ? (
              <section
                className={styles.author}
                aria-labelledby="reader-author"
              >
                <p id="reader-author" className={styles.authorLabel}>
                  <UiText id="reader.writtenBy" />
                </p>
                <p className={styles.authorName}>{post.author.name}</p>
              </section>
            ) : null}
            {hasNeighbours && neighbours ? (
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
            ) : null}
          </div>
        </div>
      </article>
    </div>
  );
}
