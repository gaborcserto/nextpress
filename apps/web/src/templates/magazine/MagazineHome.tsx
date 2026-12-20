import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";
import { TaxonomyCountLinks } from "@/components/public-content/TaxonomyCountLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath, publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MagazineHome.module.css";
import {
  MagazineFeatureItem,
  MagazineLead,
  MagazinePostCards,
  MagazinePageSlide,
  MagazineSlide,
} from "./MagazineStory";
import { MagazineTicker } from "./MagazineTicker";

import type { HomeProps } from "../types";

/**
 * Editorial front page: an optional carousel and headlines ticker, a featured group arranged by
 * the chosen layout, the latest grid, category sections and an optional sidebar. The server
 * selects each story once; this template renders the sections that have content.
 */
export function MagazineHome({
  children,
  siteName,
  homepage,
  tagBatch = { tags: [], hasMore: false, total: 0 },
  categoryBatch = { categories: [], hasMore: false, total: 0 },
  settings,
  sidebarMenu = [],
}: HomeProps) {
  // The server resolves carousel visibility and the featured layout for this template.
  const carouselPosts = homepage.carousel;
  const [lead, ...others] = homepage.featured;
  const stack = others.slice(0, 3);
  const featuredLayout = homepage.featuredLayout;
  const carouselShown = carouselPosts.length > 0;
  const tickerShown = homepage.ticker.length > 0;
  const leadShown = Boolean(lead);
  const latestShown = homepage.latest.length > 0;
  // The thick rule above Featured stories needs a visible section before it: the carousel or ticker.
  // The first visible section has none; latest and category sections use spacing, not rules.
  const featuredDivided = leadShown && (carouselShown || tickerShown);
  // The matching rule below Featured stories is drawn only when a content section follows it.
  const featuredFollowed =
    leadShown && (latestShown || homepage.categories.length > 0);
  const hasStories =
    carouselShown || leadShown || latestShown || homepage.categories.length > 0;
  // The column holds the latest list, the categories or the empty message.
  const columnHasContent =
    latestShown || homepage.categories.length > 0 || !hasStories;

  return (
    <div className={styles.home} data-home>
      <h1 className="visually-hidden">{siteName}</h1>
      {children}
      {tickerShown ? (
        <div className={styles.tickerSlot}>
          <MagazineTicker headlines={homepage.ticker} />
        </div>
      ) : null}
      {carouselShown ? (
        <FeaturedCarousel
          className={styles.carousel}
          slides={carouselPosts.map((slide) =>
            slide.kind === "POST" ? (
              <MagazineSlide key={`post-${slide.slug}`} post={slide} />
            ) : (
              <MagazinePageSlide key={`page-${slide.slug}`} page={slide} />
            ),
          )}
        />
      ) : null}
      {lead ? (
        <section
          className={[
            styles.featured,
            featuredDivided ? styles.divided : "",
            featuredFollowed ? styles.followed : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-labelledby="featured-title"
        >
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
        data-column={columnHasContent ? "true" : "false"}
      >
        <div className={styles.column}>
          {latestShown ? (
            <section className={styles.section} aria-labelledby="latest-title">
              <div className={styles.sectionHead}>
                <h2 id="latest-title" className={styles.sectionTitle}>
                  <UiText id="posts.latest" />
                </h2>
              </div>
              <MagazinePostCards posts={homepage.latest} />
            </section>
          ) : null}
          {homepage.categories.map(({ taxonomy, posts }) => (
            <section
              key={taxonomy.slug}
              className={styles.section}
              aria-labelledby={`category-${taxonomy.slug}-title`}
            >
              <div className={styles.sectionHead}>
                <h2
                  id={`category-${taxonomy.slug}-title`}
                  className={styles.sectionTitle}
                >
                  {taxonomy.name}
                </h2>
                <Link
                  className={styles.sectionLink}
                  href={publicTaxonomyPath("CATEGORY", taxonomy.slug)}
                >
                  <UiText id="home.categoryViewAll" /> {taxonomy.name} →
                </Link>
              </div>
              <MagazinePostCards posts={posts} />
            </section>
          ))}
          {!hasStories ? (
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
            {categoryBatch.categories.length > 0 ? (
              <section
                className={styles.widget}
                aria-labelledby="home-categories-title"
              >
                <h2 id="home-categories-title" className={styles.widgetTitle}>
                  <UiText id="taxonomy.categories" />
                </h2>
                <TaxonomyCountLinks items={categoryBatch.categories} />
              </section>
            ) : null}
            {tagBatch.tags.length > 0 ? (
              <section
                className={`${styles.widget} ${styles.tagWidget}`}
                aria-labelledby="home-tags-title"
              >
                <h2 id="home-tags-title" className={styles.widgetTitle}>
                  <UiText id="taxonomy.tags" />
                </h2>
                <TaxonomyCountLinks items={tagBatch.tags} showCounts={false} />
              </section>
            ) : null}
            {homepage.latest.length > 0 ? (
              <section className={styles.widget} aria-labelledby="recent-title">
                <h2 id="recent-title" className={styles.widgetTitle}>
                  <UiText id="posts.recent" />
                </h2>
                <ul className={styles.recent}>
                  {homepage.latest.slice(0, 4).map((post) => (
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
