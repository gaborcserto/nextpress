import { EditorialLabel } from "@/components/public-content/EditorialLabel";
import {
  hasCoverImage,
  PostCover,
} from "@/components/public-content/PostCover";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, LocalizedDate, UiText } from "@/lib/i18n/client";

import styles from "./MagazineStory.module.css";

import type { PublicPageSlide } from "@nextpress/shared/api-contracts";

import type { PublicPostSummary } from "@/lib/content/public-content.server";

/**
 * Author, publication date and reading time, as the reference shows them under a story.
 * Each present item is its own element, so the separator is drawn only between items.
 */
function Byline({ post }: { post: PublicPostSummary }) {
  return (
    <p className={styles.meta}>
      {post.author ? (
        <span>
          <UiText id="posts.by" /> {post.author.name}
        </span>
      ) : null}
      <LocalizedDate value={post.publishedAt} />
      {post.readingMinutes ? (
        <span>
          {post.readingMinutes} <UiText id="posts.minutesRead" />
        </span>
      ) : null}
    </p>
  );
}

function Eyebrow({ post }: { post: PublicPostSummary }) {
  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");

  if (!category && !post.editorialLabel) {
    return null;
  }

  return (
    <p className={styles.eyebrow}>
      {category ? category.name : null}
      {category && post.editorialLabel ? " · " : null}
      <EditorialLabel label={post.editorialLabel} className={styles.label} />
    </p>
  );
}

/** Lead story: a headline band over a wide photograph, the principal editorial entry. */
export function MagazineLead({ post }: { post: PublicPostSummary }) {
  return (
    <article className={styles.lead}>
      <PostCover
        cover={post.cover}
        title={post.title}
        card
        eager
        className={styles.leadMedia}
      />
      <div className={styles.leadCopy}>
        <Eyebrow post={post} />
        <h2 className={styles.leadTitle}>
          <Link
            className={styles.band}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </h2>
        {post.summary ? (
          <p className={styles.leadSummary}>{post.summary}</p>
        ) : null}
        <Byline post={post} />
      </div>
    </article>
  );
}

/** Secondary story beside the lead. Without a photograph it becomes a text-only entry. */
export function MagazineFeatureItem({ post }: { post: PublicPostSummary }) {
  return (
    <article
      className={hasCoverImage(post.cover) ? styles.item : styles.itemText}
    >
      {hasCoverImage(post.cover) ? (
        <PostCover
          cover={post.cover}
          title={post.title}
          card
          className={styles.itemMedia}
        />
      ) : null}
      <div className={styles.itemCopy}>
        <Eyebrow post={post} />
        <h3 className={styles.itemTitle}>
          <Link href={publicContentPath("POST", post.slug)}>{post.title}</Link>
        </h3>
        {post.summary ? (
          <p className={styles.itemSummary}>{post.summary}</p>
        ) : null}
        <Byline post={post} />
      </div>
    </article>
  );
}

/** Grid card for the latest stories: photograph above, headline and summary below. */
function MagazineCard({
  post,
  eager = false,
}: {
  post: PublicPostSummary;
  eager?: boolean;
}) {
  return (
    <article className={styles.card}>
      <PostCover
        cover={post.cover}
        title={post.title}
        card
        eager={eager}
        className={styles.cardMedia}
      />
      <div className={styles.cardCopy}>
        <Eyebrow post={post} />
        <h3 className={styles.cardTitle}>
          <Link
            className={styles.cardLink}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </h3>
        {post.summary ? (
          <p className={styles.cardSummary}>{post.summary}</p>
        ) : null}
        <Byline post={post} />
      </div>
    </article>
  );
}

/** Client-safe grid used by the latest list and by Load more batches. */
export function MagazinePostCards({ posts }: { posts: PublicPostSummary[] }) {
  if (posts.length === 0) {
    return (
      <p className={styles.empty}>
        <UiText id="posts.empty" />
      </p>
    );
  }

  return (
    <ul className={styles.grid} data-post-list>
      {posts.map((post, index) => (
        <li key={post.slug}>
          <MagazineCard post={post} eager={index === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Carousel slide: the headline band sits over the photograph's lower edge. */
/**
 * A carousel slide for a standard or gallery page: the cover and title only. Without a cover the
 * title fills the slide, as it does for a post.
 */
export function MagazinePageSlide({ page }: { page: PublicPageSlide }) {
  return (
    <article
      className={hasCoverImage(page.cover) ? styles.slide : styles.slideText}
    >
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
            className={styles.band}
            href={publicContentPath("PAGE", page.slug)}
          >
            {page.title}
          </Link>
        </h2>
      </div>
    </article>
  );
}

export function MagazineSlide({ post }: { post: PublicPostSummary }) {
  // Without a photograph the headline fills the slide and is centred vertically, not placed in an empty media column.
  return (
    <article
      className={hasCoverImage(post.cover) ? styles.slide : styles.slideText}
    >
      <PostCover
        cover={post.cover}
        title={post.title}
        card
        eager
        className={styles.slideMedia}
      />
      <div className={styles.slideCopy}>
        <Eyebrow post={post} />
        <h2 className={styles.slideTitle}>
          <Link
            className={styles.band}
            href={publicContentPath("POST", post.slug)}
          >
            {post.title}
          </Link>
        </h2>
        {post.summary ? (
          <p className={styles.slideSummary}>{post.summary}</p>
        ) : null}
        <Byline post={post} />
      </div>
    </article>
  );
}
