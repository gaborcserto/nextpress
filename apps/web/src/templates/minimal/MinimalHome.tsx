import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { TaxonomyCountLinks } from "@/components/public-content/TaxonomyCountLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import {
  MinimalPageSlide,
  MinimalPostCards,
  MinimalSlide,
  MinimalStory,
} from "./MinimalStory";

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

/**
 * Reading-first home: the introduction, an optional carousel, one featured story, the latest list
 * and an optional sidebar. The server selects every story and skips stories shown in earlier
 * sections, so this template only decides which sections to render.
 */
export function MinimalHome({
  children,
  siteDescription,
  homepage,
  tagBatch = { tags: [], hasMore: false, total: 0 },
  categoryBatch = { categories: [], hasMore: false, total: 0 },
  settings,
  sidebarMenu = [],
}: HomeProps) {
  // The server resolves carousel visibility for this template; an empty list renders no carousel.
  const carouselPosts = homepage.carousel;
  const [featured] = homepage.featured;
  const latest = homepage.latest;
  const categories = categoryBatch.categories;
  const hasStories =
    carouselPosts.length > 0 || Boolean(featured) || latest.length > 0;
  // The configured site description is the only introduction text; a blank one is not shown.
  const description = siteDescription?.trim() || null;

  return (
    <div className={styles.home} data-home>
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
      {children}
      {carouselPosts.length > 0 ? (
        <FeaturedCarousel
          className={styles.carousel}
          arrows={{ previous: previousArrow, next: nextArrow }}
          slides={carouselPosts.map((slide) =>
            slide.kind === "POST" ? (
              <MinimalSlide key={`post-${slide.slug}`} post={slide} />
            ) : (
              <MinimalPageSlide key={`page-${slide.slug}`} page={slide} />
            ),
          )}
        />
      ) : null}
      {featured ? (
        <section className={styles.section} aria-labelledby="featured-title">
          <h2
            id="featured-title"
            className={`${styles.sectionHeading} ${styles.featuredHeading}`}
          >
            <UiText id="posts.featured" />
          </h2>
          <MinimalStory post={featured} featured eager />
        </section>
      ) : null}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
      >
        <div className={styles.column}>
          {latest.length > 0 ? (
            <section className={styles.section} aria-labelledby="latest-title">
              <h2 id="latest-title" className={styles.sectionHeading}>
                <UiText id="posts.latest" />
              </h2>
              <MinimalPostCards posts={latest} />
            </section>
          ) : null}
          {!hasStories ? (
            <p className={styles.empty}>
              <UiText id="posts.empty" />
            </p>
          ) : null}
          <p className={styles.more}>
            <Link href="/posts">
              <UiText id="posts.all" />
            </Link>
          </p>
        </div>
        {settings.showSidebar ? (
          <aside className={styles.sidebar}>
            {description ? (
              <section className={styles.widget} aria-labelledby="about-title">
                <h2 id="about-title" className={styles.widgetTitle}>
                  <UiText id="posts.sidebarAbout" />
                </h2>
                <p className={styles.aboutName}>{description}</p>
              </section>
            ) : null}
            {categories.length > 0 ? (
              <section
                className={styles.widget}
                aria-labelledby="home-categories-title"
              >
                <h2 id="home-categories-title" className={styles.widgetTitle}>
                  <UiText id="taxonomy.categories" />
                </h2>
                <TaxonomyCountLinks
                  className={styles.categories}
                  items={categories}
                />
              </section>
            ) : null}
            {sidebarMenu.length > 0 ? (
              <UiNav label="accessibility.sidebarNavigation">
                <SidebarMenu items={sidebarMenu} />
              </UiNav>
            ) : null}
            {tagBatch.tags.length > 0 ? (
              <section
                className={`${styles.widget} ${styles.tagWidget}`}
                aria-labelledby="home-tags-title"
              >
                <h2 id="home-tags-title" className={styles.widgetTitle}>
                  <UiText id="taxonomy.tags" />
                </h2>
                <TaxonomyCountLinks
                  className={styles.categories}
                  items={tagBatch.tags}
                  showCounts={false}
                />
              </section>
            ) : null}
            {latest.length > 0 ? (
              <section className={styles.widget} aria-labelledby="recent-title">
                <h2 id="recent-title" className={styles.widgetTitle}>
                  <UiText id="posts.recent" />
                </h2>
                <ul className={styles.recent}>
                  {latest.slice(0, 3).map((post) => (
                    <li key={post.slug}>
                      <Link href={publicContentPath("POST", post.slug)}>
                        <span>{post.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
