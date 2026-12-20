import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { TagLinks } from "@/components/public-content/TagLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import { MinimalPostCards, MinimalSlide, MinimalStory } from "./MinimalStory";

import type { HomeProps } from "../types";

/**
 * Reading-first home: an optional carousel of the newest stories, one featured story,
 * the latest list, and an optional sidebar. Stories are never repeated across sections.
 */
export function MinimalHome({
  children,
  siteDescription,
  posts,
  tagBatch = { tags: [], hasMore: false },
  settings,
  sidebarMenu = [],
}: HomeProps) {
  const carouselPosts = settings.showCarousel ? posts.slice(0, 3) : [];
  const [featured, ...latest] = posts.slice(carouselPosts.length);

  return (
    <div className={styles.home} data-home>
      <h1 className={styles.heading}>
        <UiText id="posts.latestHeading" />
      </h1>
      {children}
      {carouselPosts.length > 0 ? (
        <FeaturedCarousel
          className={styles.carousel}
          slides={carouselPosts.map((post) => (
            <MinimalSlide key={post.slug} post={post} />
          ))}
        />
      ) : null}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
      >
        <div className={styles.column}>
          {featured ? (
            <section
              className={styles.section}
              aria-labelledby="featured-title"
            >
              <h2 id="featured-title" className={styles.sectionHeading}>
                <UiText id="posts.featured" />
              </h2>
              <MinimalStory post={featured} featured eager />
            </section>
          ) : null}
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
              <p>{siteDescription}</p>
            </section>
            {sidebarMenu.length > 0 ? (
              <UiNav label="accessibility.sidebarNavigation">
                <SidebarMenu items={sidebarMenu} />
              </UiNav>
            ) : null}
            {tagBatch.tags.length > 0 ? (
              <section
                className={styles.widget}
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
