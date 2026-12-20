import { pageMediaIds } from "@nextpress/shared/page-document";

import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import { PostCover } from "@/components/public-content/PostCover";
import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { RichContent } from "@/components/RichContent";
import { articleOutline } from "@/lib/content/article-outline";
import { selectMoreArticles } from "@/lib/content/more-articles";
import {
  LocaleLink as Link,
  LocalizedDate,
  UiNav,
  UiText,
} from "@/lib/i18n/client";

import styles from "./MagazineArticle.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { PostProps } from "../types";

export function MagazinePost({
  content: post,
  children,
  additionalPosts = [],
}: PostProps) {
  const coverAlreadyAuthored =
    post.pageDocument &&
    pageMediaIds(post.pageDocument).some(
      (id) => post.cover?.url === `/media/${id}`,
    );

  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");
  const more = selectMoreArticles(post.slug, additionalPosts);
  const minutes = articleOutline(post.content).minutes;

  return (
    <div className={styles.wrap}>
      <UiNav label="accessibility.postNavigation">
        <Link className={styles.back} href="/posts">
          ← <UiText id="post.backToStories" />
        </Link>
      </UiNav>
      <article className={styles.article}>
        <header className={styles.header}>
          {category ? <p className={styles.kicker}>{category.name}</p> : null}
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
          <p className={styles.meta}>
            {post.author ? (
              <span className={styles.author}>{post.author.name}</span>
            ) : null}
            {post.publishedAt ? (
              <LocalizedDate value={post.publishedAt} />
            ) : null}
            {minutes ? (
              <span>
                {minutes} <UiText id="posts.minutesRead" />
              </span>
            ) : null}
          </p>
        </header>
        {coverAlreadyAuthored ? null : (
          <PostCover
            cover={post.cover}
            title={post.title}
            eager
            className={styles.cover}
          />
        )}
        <RichContent content={post.content} className={styles.prose} />
        {children}
        <footer className={styles.footer}>
          <PostTaxonomies taxonomies={post.taxonomies} />
        </footer>
        {more.length > 0 ? (
          <section
            className={styles.more}
            aria-labelledby="more-articles-title"
          >
            <h2 id="more-articles-title" className={styles.moreHeading}>
              <UiText id="posts.relatedStories" />
            </h2>
            <MagazinePostCards posts={more} />
          </section>
        ) : null}
      </article>
    </div>
  );
}
