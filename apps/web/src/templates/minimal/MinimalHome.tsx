import { UiText, LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import { MinimalHomeLatest } from "./MinimalHomeLatest";
import {
  MinimalHomeCarousel,
  MinimalHomeFeatured,
  MinimalHomeIntro,
} from "./MinimalHomeSections";
import { MinimalHomeSidebar } from "./MinimalHomeSidebar";

import type { HomeProps } from "../types";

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
  const hasStories =
    carouselPosts.length > 0 || Boolean(featured) || latest.length > 0;
  // The configured site description is the only introduction text; a blank one is not shown.
  const description = siteDescription?.trim() || null;

  return (
    <div className={styles.home} data-home>
      <MinimalHomeIntro description={description} />
      {children}
      {carouselPosts.length > 0 ? (
        <MinimalHomeCarousel posts={carouselPosts} />
      ) : null}
      {featured ? <MinimalHomeFeatured post={featured} /> : null}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
      >
        <div className={styles.column}>
          {latest.length > 0 ? <MinimalHomeLatest posts={latest} /> : null}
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
          <MinimalHomeSidebar
            description={description}
            categories={categoryBatch.categories}
            sidebarMenu={sidebarMenu}
            tags={tagBatch.tags}
            latest={latest}
          />
        ) : null}
      </div>
    </div>
  );
}
