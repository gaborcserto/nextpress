import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { UiText, LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import { MinimalPageSlide, MinimalSlide, MinimalStory } from "./MinimalStory";

import type { HomeProps } from "../types";

/** The reference's arrow glyphs: a shaft with a head, drawn on a 24-unit grid. */
const previousArrow = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M20 12H4 M11 5L4 12l7 7" />
  </svg>
);

const nextArrow = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M4 12h16 M13 5l7 7-7 7" />
  </svg>
);

// The page's lead: its heading, the configured description when present, and the archive link.
export function MinimalHomeIntro({
  description,
}: {
  description: string | null;
}) {
  return (
    <div className={styles.intro}>
      <div className={styles.introCopy}>
        <h1 className={styles.heading}>
          <UiText id="posts.latestHeading" />
        </h1>
        {description ? <p className={styles.lead}>{description}</p> : null}
        <Link className={styles.introLink} href="/posts">
          <UiText id="home.browseArchive" /> →
        </Link>
      </div>
    </div>
  );
}

export function MinimalHomeCarousel({
  posts,
}: {
  posts: HomeProps["homepage"]["carousel"];
}) {
  return (
    <FeaturedCarousel
      className={styles.carousel}
      arrows={{ previous: previousArrow, next: nextArrow }}
      slides={posts.map((slide) =>
        slide.kind === "POST" ? (
          <MinimalSlide key={`post-${slide.slug}`} post={slide} />
        ) : (
          <MinimalPageSlide key={`page-${slide.slug}`} page={slide} />
        ),
      )}
    />
  );
}

export function MinimalHomeFeatured({
  post,
}: {
  post: HomeProps["homepage"]["featured"][number];
}) {
  return (
    <section className={styles.section} aria-labelledby="featured-title">
      <h2
        id="featured-title"
        className={`${styles.sectionHeading} ${styles.featuredHeading}`}
      >
        <UiText id="posts.featured" />
      </h2>
      <MinimalStory post={post} featured eager />
    </section>
  );
}
