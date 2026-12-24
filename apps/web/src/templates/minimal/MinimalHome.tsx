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
 * Reading-first home: the introduction, the optional sections in the chosen order (carousel and
 * one featured story), then the base content in the main column, either the latest list or the
 * selected page's body, with an optional sidebar. The server resolves every story and skips
 * stories shown in earlier sections, so this template decides only how the sections are arranged.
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
  const latest = homepage.latest;
  const basePage = homepage.basePage !== null;
  const hasSections =
    homepage.carousel.length > 0 || homepage.featured.length > 0;
  // The configured site description is the only introduction text; a blank one is not shown.
  const description = siteDescription?.trim() || null;

  return (
    <div className={styles.home} data-home>
      <MinimalHomeIntro description={description} />
      {homepage.order.map((key) => (
        <MinimalSection key={key} section={key} homepage={homepage} />
      ))}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
      >
        <div className={styles.column}>
          {basePage ? (
            children
          ) : latest.length > 0 ? (
            <MinimalHomeLatest posts={latest} />
          ) : null}
          {!hasSections && !basePage && latest.length === 0 ? (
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

// The sections this template renders. Magazine-only sections never reach this template.
function MinimalSection({
  section,
  homepage,
}: {
  section: HomeProps["homepage"]["order"][number];
  homepage: HomeProps["homepage"];
}) {
  if (section === "carousel") {
    return homepage.carousel.length > 0 ? (
      <MinimalHomeCarousel posts={homepage.carousel} />
    ) : null;
  }

  if (section === "featured") {
    const [featured] = homepage.featured;

    return featured ? <MinimalHomeFeatured post={featured} /> : null;
  }

  return null;
}
