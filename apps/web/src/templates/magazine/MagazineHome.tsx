import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { TagLinks } from "@/components/public-content/TagLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MagazineHome.module.css";
import {
  MagazineFeatureItem,
  MagazineLead,
  MagazinePostCards,
  MagazineSlide,
} from "./MagazineStory";

import type { HomeProps } from "../types";

/**
 * Editorial front page: an optional carousel, a featured group whose arrangement follows the
 * chosen layout, the latest grid, and an optional sidebar. Stories are never repeated.
 */
export function MagazineHome({
  children,
  posts,
  tagBatch = { tags: [], hasMore: false },
  settings,
  sidebarMenu = [],
}: HomeProps) {
  const carouselPosts = settings.showCarousel ? posts.slice(0, 3) : [];
  const rest = posts.slice(carouselPosts.length);
  const [lead, ...others] = rest;
  const stack = others.slice(0, 3);
  const latest = others.slice(3);
  const featuredLayout =
    "featuredLayout" in settings ? settings.featuredLayout : "lead";

  return (
    <div className={styles.home} data-home>
      <h1 className="visually-hidden">
        <UiText id="posts.latestHeading" />
      </h1>
      {children}
      {carouselPosts.length > 0 ? (
        <FeaturedCarousel
          className={styles.carousel}
          slides={carouselPosts.map((post) => (
            <MagazineSlide key={post.slug} post={post} />
          ))}
        />
      ) : null}
      {lead ? (
        <section className={styles.featured} aria-labelledby="featured-title">
          <div className={styles.sectionHead}>
            <h2 id="featured-title" className={styles.sectionTitle}>
              <UiText id="posts.featuredStories" />
            </h2>
            <Link className={styles.sectionLink} href="/posts">
              <UiText id="posts.all" /> →
            </Link>
          </div>
          <div className={styles.featureGrid} data-layout={featuredLayout}>
            <MagazineLead post={lead} />
            {stack.length > 0 ? (
              <div className={styles.stack}>
                {stack.map((post) => (
                  <MagazineFeatureItem key={post.slug} post={post} />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
      >
        <div className={styles.column}>
          {latest.length > 0 ? (
            <section className={styles.section} aria-labelledby="latest-title">
              <div className={styles.sectionHead}>
                <h2 id="latest-title" className={styles.sectionTitle}>
                  <UiText id="posts.latest" />
                </h2>
              </div>
              <MagazinePostCards posts={latest} />
            </section>
          ) : null}
          {posts.length === 0 ? (
            <p className={styles.empty}>
              <UiText id="posts.empty" />
            </p>
          ) : null}
        </div>
        {settings.showSidebar ? (
          <aside className={styles.sidebar}>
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
                  {posts.slice(0, 4).map((post) => (
                    <li key={post.slug}>
                      <Link href={publicContentPath("POST", post.slug)}>
                        {post.title}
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
