import { z } from "zod";

import { PublicAppearanceSchema } from "../appearance";
import { PublicDiscoverySchema } from "../discovery-settings";
import { ContentSlugSchema } from "../editorial/content";
import {
  PostListingModeSchema,
  MAX_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  DEFAULT_POSTS_PER_PAGE,
} from "../post-listing-settings";
import { SiteDateTimeSchema } from "../site-date-time";
import {
  PublicPostSummarySchema,
  PublicTaxonomySchema,
} from "./public-content";

const navigationItem = z.strictObject({ slug: z.string(), title: z.string() });
export const PublicNavigationSchema = z.strictObject({
  header: z.array(navigationItem),
  footer: z.array(navigationItem),
});
/** Public announcement; null text or link means the field is absent. */
export const PublicAnnouncementSchema = z.strictObject({
  text: z.string(),
  linkLabel: z.string().nullable(),
  linkUrl: z.string().nullable(),
  dismissible: z.boolean(),
});

export const PublicSiteSettingsSchema = z.strictObject({
  dateTime: SiteDateTimeSchema.optional(),
  appearance: PublicAppearanceSchema.optional(),
  siteName: z.string(),
  siteDescription: z.string(),
  postListingMode: PostListingModeSchema,
  postsPerPage: z.number().int().min(1).max(MAX_POSTS_PER_PAGE),
  // Optional so payloads from before announcements still parse.
  announcement: PublicAnnouncementSchema.nullable().optional(),
  discovery: PublicDiscoverySchema,
});
export const PublicPaginationSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_POSTS_PER_PAGE)
    .default(DEFAULT_POSTS_PER_PAGE),
  offset: z.coerce.number().int().min(0).max(MAX_POSTS_OFFSET).default(0),
});
export const SessionDiscoverySchema = z.strictObject({
  user: z
    .strictObject({
      id: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      // The resolved avatar: a local Media Library image when chosen, otherwise the provider image.
      image: z.string().nullable(),
      role: z.enum(["ADMIN", "EDITOR", "AUTHOR", "SUBSCRIBER"]).nullable(),
    })
    .nullable(),
});
export const ProviderDiscoverySchema = z.strictObject({
  providers: z.array(
    z.enum(["apple", "discord", "facebook", "github", "google", "twitter"]),
  ),
});

export const PublicSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value.replace(/\s+/g, " "))
    .default(""),
  type: z.enum(["all", "posts", "pages"]).default("all"),
  sort: z.enum(["relevance", "newest"]).default("relevance"),
  category: ContentSlugSchema.optional(),
  tag: ContentSlugSchema.optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export const PublicSearchResultSchema = z.object({
  results: z
    .array(PublicPostSummarySchema.extend({ type: z.enum(["POST", "PAGE"]) }))
    .max(10),
  total: z.number().int().nonnegative(),
  taxonomies: z.array(PublicTaxonomySchema),
});
