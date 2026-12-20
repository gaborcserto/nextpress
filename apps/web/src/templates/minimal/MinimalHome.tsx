import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { TagLinks } from "@/components/public-content/TagLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath, publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import { MinimalPostCards, MinimalSlide, MinimalStory } from "./MinimalStory";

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
 * Reading-first home: the introduction, an optional carousel of the newest stories, one featured
 * story, the latest list, and an optional sidebar. Stories are never repeated across sections.
 */
export function MinimalHome({
  children,
  siteName,
  siteDescription,
  posts,
  tagBatch = { tags: [], hasMore: false },
  settings,
  sidebarMenu = [],
}: HomeProps) {
  const carouselPosts = settings.showCarousel ? posts.slice(0, 3) : [];
  const [featured, ...latest] = posts.slice(carouselPosts.length);
  const categories = [
    ...new Map(
      posts
        .flatMap(({ taxonomies }) => taxonomies)
        .filter(({ type }) => type === "CATEGORY")
        .map((category) => [category.slug, category]),
    ).values(),
  ];

  return (
    <div className={styles.home} data-home>
      <div className={styles.intro}>
        <div className={styles.introCopy}>
          <h1 className={styles.heading}>
            <UiText id="posts.latestHeading" />
          </h1>
          {siteDescription ? (
            <p className={styles.lead}>{siteDescription}</p>
          ) : null}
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
          slides={carouselPosts.map((post) => (
            <MinimalSlide key={post.slug} post={post} />
          ))}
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
          {posts.length === 0 ? (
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
            <section className={styles.widget} aria-labelledby="about-title">
              <h2 id="about-title" className={styles.widgetTitle}>
                <UiText id="posts.sidebarAbout" />
              </h2>
              <p className={styles.aboutName}>{siteName}</p>
            </section>
            {categories.length > 0 ? (
              <section
                className={styles.widget}
                aria-labelledby="home-categories-title"
              >
                <h2 id="home-categories-title" className={styles.widgetTitle}>
                  <UiText id="taxonomy.categories" />
                </h2>
                <ul className={styles.categories}>
                  {categories.map(({ slug, name }) => (
                    <li key={slug}>
                      <Link href={publicTaxonomyPath("CATEGORY", slug)}>
                        {name}
                      </Link>
                    </li>
                  ))}
                </ul>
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
                <TagLinks tags={tagBatch.tags} />
              </section>
            ) : null}
            {posts.length > 0 ? (
              <section className={styles.widget} aria-labelledby="recent-title">
                <h2 id="recent-title" className={styles.widgetTitle}>
                  <UiText id="posts.recent" />
                </h2>
                <ul className={styles.recent}>
                  {posts.slice(0, 3).map((post) => (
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
