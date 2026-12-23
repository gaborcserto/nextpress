import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";

import { MagazineFeatured } from "./MagazineFeatured";
import styles from "./MagazineHome.module.css";
import { MagazineHomeColumn } from "./MagazineHomeColumn";
import { MagazineHomeSidebar } from "./MagazineHomeSidebar";
import { MagazinePageSlide, MagazineSlide } from "./MagazineStory";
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
  const sections = homepageSections(homepage);
  const {
    carouselShown,
    tickerShown,
    lead,
    stack,
    featuredDivided,
    featuredFollowed,
    hasStories,
    columnHasContent,
  } = sections;

  return (
    <div className={styles.home} data-home>
      <h1 className="visually-hidden">{siteName}</h1>
      {children}
      <MagazineHomeTop
        headlines={homepage.ticker}
        slides={homepage.carousel}
        tickerShown={tickerShown}
        carouselShown={carouselShown}
      />
      {lead ? (
        <MagazineFeatured
          lead={lead}
          stack={stack}
          layout={homepage.featuredLayout}
          divided={featuredDivided}
          followed={featuredFollowed}
        />
      ) : null}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
        data-column={columnHasContent ? "true" : "false"}
      >
        <MagazineHomeColumn homepage={homepage} hasStories={hasStories} />
        {settings.showSidebar ? (
          <MagazineHomeSidebar
            homepage={homepage}
            sidebarMenu={sidebarMenu}
            categories={categoryBatch.categories}
            tags={tagBatch.tags}
          />
        ) : null}
      </div>
    </div>
  );
}

// Which homepage sections render and how the rules between them are drawn. The server resolves
// the content; this decides only the spacing and the rules around the sections that have stories.
function homepageSections(homepage: HomeProps["homepage"]) {
  const [lead, ...others] = homepage.featured;
  const carouselShown = homepage.carousel.length > 0;
  const tickerShown = homepage.ticker.length > 0;
  const latestShown = homepage.latest.length > 0;
  const categoriesShown = homepage.categories.length > 0;
  const hasStories =
    carouselShown || Boolean(lead) || latestShown || categoriesShown;

  return {
    carouselShown,
    tickerShown,
    lead,
    stack: others.slice(0, 3),
    latestShown,
    // The thick rule above Featured needs a visible section before it: the carousel or ticker.
    featuredDivided: Boolean(lead) && (carouselShown || tickerShown),
    // The matching rule below Featured is drawn only when a content section follows it.
    featuredFollowed: Boolean(lead) && (latestShown || categoriesShown),
    hasStories,
    // The column holds the latest list, the categories or the empty message.
    columnHasContent: latestShown || categoriesShown || !hasStories,
  };
}

// The headlines ticker and the carousel sit above the featured group; each renders only when it has content.
function MagazineHomeTop({
  headlines,
  slides,
  tickerShown,
  carouselShown,
}: {
  headlines: HomeProps["homepage"]["ticker"];
  slides: HomeProps["homepage"]["carousel"];
  tickerShown: boolean;
  carouselShown: boolean;
}) {
  return (
    <>
      {tickerShown ? (
        <div className={styles.tickerSlot}>
          <MagazineTicker headlines={headlines} />
        </div>
      ) : null}
      {carouselShown ? (
        <FeaturedCarousel
          className={styles.carousel}
          slides={slides.map((slide) =>
            slide.kind === "POST" ? (
              <MagazineSlide key={`post-${slide.slug}`} post={slide} />
            ) : (
              <MagazinePageSlide key={`page-${slide.slug}`} page={slide} />
            ),
          )}
        />
      ) : null}
    </>
  );
}
