import { FeaturedCarousel } from "@/components/public-content/FeaturedCarousel";

import { MagazineFeatured } from "./MagazineFeatured";
import styles from "./MagazineHome.module.css";
import { MagazineHomeColumn } from "./MagazineHomeColumn";
import { MagazineHomeSidebar } from "./MagazineHomeSidebar";
import { MagazinePageSlide, MagazineSlide } from "./MagazineStory";
import { MagazineTicker } from "./MagazineTicker";

import type { HomeProps } from "../types";

/**
 * Editorial front page: the optional carousel, headlines ticker and featured group, in the chosen
 * order, above a main column that holds the categories and the base content, with an optional
 * sidebar. The server selects each story once; this template renders the sections that have content.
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

  return (
    <div className={styles.home} data-home>
      <h1 className="visually-hidden">{siteName}</h1>
      {homepage.order.map((key) => (
        <MagazineSection
          key={key}
          section={key}
          homepage={homepage}
          featuredDivided={sections.featuredDivided}
          featuredFollowed={sections.featuredFollowed}
        />
      ))}
      <div
        className={styles.layout}
        data-sidebar={settings.showSidebar ? "true" : "false"}
        data-column={sections.columnHasContent ? "true" : "false"}
      >
        <MagazineHomeColumn
          homepage={homepage}
          hasStories={sections.hasStories}
          baseShown={homepage.basePage !== null}
        >
          {children}
        </MagazineHomeColumn>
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
  const baseShown = homepage.basePage !== null;
  const hasStories =
    carouselShown || Boolean(lead) || latestShown || categoriesShown;

  return {
    lead,
    stack: others.slice(0, 3),
    // The thick rule above Featured needs a visible section before it: the carousel or ticker.
    featuredDivided: Boolean(lead) && (carouselShown || tickerShown),
    // The matching rule below Featured is drawn only when a content section follows it.
    featuredFollowed:
      Boolean(lead) && (latestShown || categoriesShown || baseShown),
    hasStories,
    // The column holds the categories, the base content or the empty message.
    columnHasContent:
      latestShown || categoriesShown || baseShown || !hasStories,
  };
}

// One full-width section. Categories belong to the main column and are rendered there, so they
// render nothing here; the server never sends categories to the Minimal template.
function MagazineSection({
  section,
  homepage,
  featuredDivided,
  featuredFollowed,
}: {
  section: HomeProps["homepage"]["order"][number];
  homepage: HomeProps["homepage"];
  featuredDivided: boolean;
  featuredFollowed: boolean;
}) {
  if (section === "carousel") {
    return homepage.carousel.length > 0 ? (
      <FeaturedCarousel
        className={styles.carousel}
        slides={homepage.carousel.map((slide) =>
          slide.kind === "POST" ? (
            <MagazineSlide key={`post-${slide.slug}`} post={slide} />
          ) : (
            <MagazinePageSlide key={`page-${slide.slug}`} page={slide} />
          ),
        )}
      />
    ) : null;
  }

  if (section === "ticker") {
    return homepage.ticker.length > 0 ? (
      <div className={styles.tickerSlot}>
        <MagazineTicker headlines={homepage.ticker} />
      </div>
    ) : null;
  }

  if (section === "featured") {
    const [lead, ...others] = homepage.featured;

    return lead ? (
      <MagazineFeatured
        lead={lead}
        stack={others.slice(0, 3)}
        layout={homepage.featuredLayout}
        divided={featuredDivided}
        followed={featuredFollowed}
      />
    ) : null;
  }

  return null;
}
