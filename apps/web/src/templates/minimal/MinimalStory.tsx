import {
  hasCoverImage,
  PostCover,
} from "@/components/public-content/PostCover";
import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, LocalizedDate, UiText } from "@/lib/i18n/client";

import styles from "./MinimalStory.module.css";

import type { PublicPostSummary } from "@/lib/content/public-content.server";

/** Story card used by every Minimal list: a row with a square-cornered image and text. */
export function MinimalStory({
  post,
  eager = false,
  featured = false,
}: {
  post: PublicPostSummary;
  eager?: boolean;
  featured?: boolean;
}) {
  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");
  const Heading = featured ? "h2" : "h3";

  return (
    <article
      className={[
        featured ? styles.featured : styles.story,
        hasCoverImage(post.cover) ? null : styles.textOnly,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <PostCover
        cover={post.cover}
        title={post.title}
        card
        eager={eager}
        className={styles.media}
      />
      <div className={styles.copy}>
        {category ? <p className={styles.eyebrow}>{category.name}</p> : null}
        <Heading className={styles.title}>
          <Link
            className={styles.titleLink}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </Heading>
        {post.summary ? <p className={styles.summary}>{post.summary}</p> : null}
        <p className={styles.meta}>
          <LocalizedDate value={post.publishedAt} />
          {post.author ? (
            <span className={styles.byline}>
              <UiText id="posts.by" /> {post.author.name}
            </span>
          ) : null}
        </p>
        <PostTaxonomies taxonomies={post.taxonomies} />
      </div>
    </article>
  );
}

/** Client-safe list used by Latest posts and by the archive's Load more batches. */
export function MinimalPostCards({ posts }: { posts: PublicPostSummary[] }) {
  if (posts.length === 0) {
    return (
      <p className={styles.empty}>
        <UiText id="posts.empty" />
      </p>
    );
  }

  return (
    <ul className={styles.list} data-post-list>
      {posts.map((post, index) => (
        <li key={post.slug}>
          <MinimalStory post={post} eager={index === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Carousel slide: the same story, presented as a wide image with a short summary. */
export function MinimalSlide({ post }: { post: PublicPostSummary }) {
  return (
    <article className={styles.slide}>
      <PostCover
        cover={post.cover}
        title={post.title}
        card
        eager
        className={styles.slideMedia}
      />
      <div className={styles.slideCopy}>
        <h2 className={styles.slideTitle}>
          <Link
            className={styles.titleLink}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </h2>
        {post.summary ? <p className={styles.summary}>{post.summary}</p> : null}
      </div>
    </article>
  );
}
