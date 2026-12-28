import { z } from "zod";

import { TagWithUsageSchema } from "./editorial";
import { date, nullableString, publicationState } from "./shared-fields";
import { PageTypeSchema, ContentLayoutSchema } from "../editorial/content";

export const ContentListFiltersSchema = z.object({
  q: z.string().trim().max(200).optional(),
  direction: z.enum(["asc", "desc"]).optional(),
  status: z
    .enum(["DRAFT", "PUBLISHED", "SCHEDULED", "MISSING_DATE"])
    .optional(),
  sort: z
    .enum(["title", "author", "createdAt", "updatedAt", "publishedAt"])
    .optional(),
  // Author-filtered listings: the profile and Users links use the same definitions as their counts.
  authorId: z.string().min(1).max(64).optional(),
});
const taxonomySlug = z.string().trim().min(1).max(200);
export const PostListFiltersSchema = ContentListFiltersSchema.extend({
  tag: taxonomySlug.optional(),
  category: taxonomySlug.optional(),
});
export const PageListFiltersSchema = ContentListFiltersSchema.extend({
  pageType: PageTypeSchema.optional(),
});

export const HomepageSelectionSchema = z.strictObject({
  id: z.string().nullable(),
  title: nullableString,
  // Publication state of the Homepage, so the Menus picker can show it like any other page.
  status: z.enum(["DRAFT", "PUBLISHED"]).nullable(),
});
export const TaxonomyListFiltersSchema = ContentListFiltersSchema.pick({
  q: true,
  direction: true,
}).extend({
  sort: z.enum(["name", "slug", "usedCount"]).optional(),
  type: z.enum(["TAG", "CATEGORY"]),
  usage: z.enum(["all", "unused"]).optional(),
});
export const ListPaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  pages: z.number().int(),
});
export const TaxonomyListSchema = ListPaginationSchema.extend({
  items: z.array(TagWithUsageSchema),
});
export const ContentListSchema = ListPaginationSchema.extend({
  items: z.array(
    z.object({
      id: z.string(),
      type: z.enum(["PAGE", "POST"]),
      layout: ContentLayoutSchema.optional(),
      status: z.enum(["DRAFT", "PUBLISHED"]),
      publishedAt: date.nullable(),
      publicationState,
      slug: z.string(),
      title: z.string(),
      excerpt: nullableString,
      authorName: nullableString.optional(),
      cover: z
        .object({
          id: z.string(),
          url: z.string(),
          alt: nullableString,
          mime: z.string(),
          width: z.number().int().nullable(),
          height: z.number().int().nullable(),
        })
        .nullable()
        .optional(),
      createdAt: date.optional(),
      updatedAt: date,
      workingVersion: z.number().int().nonnegative(),
    }),
  ),
  // Whole-collection totals; optional so list responses without them still parse.
  counts: z
    .object({
      total: z.number().int().nonnegative(),
      published: z.number().int().nonnegative(),
      drafts: z.number().int().nonnegative(),
      scheduled: z.number().int().nonnegative(),
    })
    .optional(),
});
const dashboardContent = ContentListSchema.shape.items.element.pick({
  id: true,
  title: true,
  type: true,
});
const count = z.number().int().nonnegative();
const dashboardRecentContent = dashboardContent.extend({
  updatedAt: date,
  publicationState,
  authorName: nullableString,
  // Profile image of the author, when the account has one; the avatar falls back to initials.
  authorImage: nullableString,
});
export const DashboardSummarySchema = z.object({
  posts: z.object({ total: count, published: count }),
  pages: z.object({ total: count, published: count }),
  drafts: count,
  scheduled: count,
  missingPublicationDate: count,
  recentContent: z.array(dashboardRecentContent).max(5),
  recentDrafts: z.array(dashboardRecentContent).max(3),
  scheduledContent: z
    .array(dashboardContent.extend({ publishedAt: date }))
    .max(5),
  contentHealth: z.object({
    postsWithoutCover: count,
    imagesWithoutAlt: count,
  }),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;
