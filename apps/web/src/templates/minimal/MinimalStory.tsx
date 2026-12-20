import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import {
  hasCoverImage,
  PostCover,
} from "@/components/public-content/PostCover";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, LocalizedDate, UiText } from "@/lib/i18n/client";

import styles from "./MinimalStory.module.css";

import type { PublicPageSlide } from "@nextpress/shared/api-contracts";

import type { PublicPostSummary } from "@/lib/content/public-content.server";

/**
 * A carousel slide for a standard or gallery page: the cover and title only. Pages have no
 * summary, category, date or reading time, so none of those containers is rendered.
 */
export function MinimalPageSlide({ page }: { page: PublicPageSlide }) {
  return (
    <article className={styles.slide}>
      <PostCover
        cover={page.cover}
        title={page.title}
        card
        eager
        className={styles.slideMedia}
      />
      <div className={styles.slideCopy}>
        <h2 className={styles.slideTitle}>
          <Link
            className={styles.titleLink}
            href={publicContentPath("PAGE", page.slug)}
          >
            {page.title}
          </Link>
        </h2>
      </div>
    </article>
  );
}

/** Publication date and reading time, as the reference shows them below the summary. */
function StoryMeta({ post }: { post: PublicPostSummary }) {
  return (
    <p className={styles.meta}>
      <LocalizedDate value={post.publishedAt} />
      {post.readingMinutes ? (
        <>
          {" · "}
          {post.readingMinutes} <UiText id="posts.minutesRead" />
        </>
      ) : null}
    </p>
  );
}

/**
 * Story card used by every Minimal list. Tags and bylines stay on the article page, as the
 * reference card does by default; a missing cover gives a text-only card.
 */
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
        {category || post.editorialLabel ? (
          <p className={styles.eyebrow}>
            {category ? category.name : null}
            {category && post.editorialLabel ? " · " : null}
            <EditorialLabel label={post.editorialLabel} />
          </p>
        ) : null}
        <Heading className={styles.title}>
          <Link
            className={styles.titleLink}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </Heading>
        {post.summary ? <p className={styles.summary}>{post.summary}</p> : null}
        <StoryMeta post={post} />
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

/** Carousel slide: the same story as a wide image beside its category, headline, summary and meta. */
export function MinimalSlide({ post }: { post: PublicPostSummary }) {
  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");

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
        {category || post.editorialLabel ? (
          <p className={styles.eyebrow}>
            {category ? category.name : null}
            {category && post.editorialLabel ? " · " : null}
            <EditorialLabel label={post.editorialLabel} />
          </p>
        ) : null}
        <h2 className={styles.slideTitle}>
          <Link
            className={styles.titleLink}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </h2>
        {post.summary ? (
          <p className={styles.slideSummary}>{post.summary}</p>
        ) : null}
        <StoryMeta post={post} />
      </div>
    </article>
  );
}
