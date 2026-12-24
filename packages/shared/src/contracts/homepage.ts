import { z } from "zod";

import {
  FEATURED_LAYOUTS,
  HOMEPAGE_LIMITS,
  HOMEPAGE_SECTION_KEYS,
} from "../homepage-settings";
import {
  PublicCoverSchema,
  PublicPostSummarySchema,
  PublicTaxonomySchema,
} from "./public-content";
import { PublicAnnouncementSchema } from "./public-site";

/**
 * Editorial homepage composition. Selection, exclusion and visibility are resolved on the
 * server; templates only choose which sections to render.
 */
/**
 * A carousel page slide. Pages carry only the title and cover: no summary, category, date, author
 * or reading time, which belong to posts.
 */
export const PublicPageSlideSchema = z.strictObject({
  kind: z.literal("PAGE"),
  slug: z.string(),
  title: z.string(),
  layout: z.enum(["STANDARD", "GALLERY"]),
  cover: PublicCoverSchema.optional(),
});
export type PublicPageSlide = z.infer<typeof PublicPageSlideSchema>;

export const PublicHomepageSchema = z.strictObject({
  // Display order of the optional sections. Each section renders above the base content.
  order: z
    .array(z.enum(HOMEPAGE_SECTION_KEYS))
    .length(HOMEPAGE_SECTION_KEYS.length),
  // The selected standard page that forms the base content, or null for the latest stories.
  basePage: z.strictObject({ slug: z.string(), title: z.string() }).nullable(),
  // Layout of the featured group for the Magazine template; the other template ignores it.
  featuredLayout: z.enum(FEATURED_LAYOUTS),
  carousel: z
    .array(
      z.discriminatedUnion("kind", [
        PublicPostSummarySchema.extend({ kind: z.literal("POST") }),
        PublicPageSlideSchema,
      ]),
    )
    .max(HOMEPAGE_LIMITS.carouselSlides.max),
  featured: z.array(PublicPostSummarySchema).max(HOMEPAGE_LIMITS.featuredPicks),
  latest: z
    .array(PublicPostSummarySchema)
    .max(HOMEPAGE_LIMITS.latestStories.max),
  categories: z
    .array(
      z.strictObject({
        taxonomy: PublicTaxonomySchema.extend({ type: z.literal("CATEGORY") }),
        posts: z
          .array(PublicPostSummarySchema)
          .max(HOMEPAGE_LIMITS.categoryStories),
      }),
    )
    .max(HOMEPAGE_LIMITS.categorySections),
  ticker: z
    .array(z.strictObject({ slug: z.string(), title: z.string() }))
    .max(HOMEPAGE_LIMITS.tickerHeadlines),
  announcement: PublicAnnouncementSchema.nullable(),
});
export type PublicHomepage = z.infer<typeof PublicHomepageSchema>;
