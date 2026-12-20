import { z } from "zod";

import { PublicAppearanceSchema } from "./appearance";
import {
  ContentLayoutSchema,
  PageTypeSchema,
  ContentSlugSchema,
  EMPTY_RICH_CONTENT,
  SerializedRichContentSchema,
  RichBlocksSchema,
  RichDocumentSchema,
} from "./editorial/content";
import { PageDocumentSchema } from "./editorial/page-document";
import { EditorialLabelSchema } from "./editorial-label";
import {
  AdminHomepageSettingsSchema,
  FEATURED_LAYOUTS,
  HOMEPAGE_LIMITS,
  HomepageSettingsSchema,
} from "./homepage-settings";
import {
  EditorImageSchema,
  GalleryIdsSchema,
  GalleryImageSchema,
  ImageVariantSchema,
  MediaIdSchema,
  maxGalleryImages,
} from "./media";
import {
  PostListingModeSchema,
  MAX_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  DEFAULT_POSTS_PER_PAGE,
} from "./post-listing-settings";
import { SiteDateTimeSchema } from "./site-date-time";

export const TagIdsSchema = z
  .array(z.string().trim().min(1).max(64))
  .max(100, "At most 100 tags may be assigned")
  .refine(
    (ids) => new Set(ids).size === ids.length,
    "Duplicate tag IDs are not allowed",
  )
  .default([]);

export const TagCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
});
export const TagUpdateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  slug: ContentSlugSchema,
});

const contentWriteFields = {
  type: z.enum(["PAGE", "POST"]),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: ContentSlugSchema,
  title: z.string().trim().min(1).max(300),
  excerpt: SerializedRichContentSchema.pipe(z.string().max(10_000)),
  content: SerializedRichContentSchema,
  layout: ContentLayoutSchema,
  listingTaxonomyId: z.string().trim().min(1).max(191).nullable(),
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  editorialLabel: EditorialLabelSchema.nullable(),
};

/** Create PAGE / POST */
export const PageSchema = z.object({
  type: contentWriteFields.type,
  status: contentWriteFields.status,
  slug: contentWriteFields.slug,
  title: contentWriteFields.title,
  excerpt: contentWriteFields.excerpt.default(EMPTY_RICH_CONTENT),
  content: contentWriteFields.content.default(EMPTY_RICH_CONTENT),
  layout: contentWriteFields.layout.optional(),
  listingTaxonomyId: contentWriteFields.listingTaxonomyId.optional(),
  inHeaderMenu: contentWriteFields.inHeaderMenu.optional(),
  inFooterMenu: contentWriteFields.inFooterMenu.optional(),
  publishedAt: contentWriteFields.publishedAt.optional(),
  editorialLabel: contentWriteFields.editorialLabel.optional(),
  homepageComposition: HomepageSettingsSchema.nullable().optional(),
  coverId: MediaIdSchema.nullable().optional(),
  pageDocument: PageDocumentSchema.optional(),
  galleryIds: GalleryIdsSchema.optional(),

  tagIds: TagIdsSchema,
});

export type PageCreateInput = Omit<z.infer<typeof PageSchema>, "tagIds">;

/** Update PAGE / POST */
export const PageUpdateSchema = z.object({
  expectedVersion: z.number().int().min(0).max(2_147_483_646),
  coverId: MediaIdSchema.nullable().optional(),
  pageDocument: PageDocumentSchema.optional(),
  galleryIds: GalleryIdsSchema.optional(),
  type: contentWriteFields.type.optional(),
  status: contentWriteFields.status.optional(),
  slug: contentWriteFields.slug.optional(),
  title: contentWriteFields.title.optional(),
  excerpt: contentWriteFields.excerpt.optional(),
  content: contentWriteFields.content.optional(),
  layout: contentWriteFields.layout.optional(),
  listingTaxonomyId: contentWriteFields.listingTaxonomyId.optional(),
  inHeaderMenu: contentWriteFields.inHeaderMenu.optional(),
  inFooterMenu: contentWriteFields.inFooterMenu.optional(),
  publishedAt: contentWriteFields.publishedAt.optional(),
  editorialLabel: contentWriteFields.editorialLabel.optional(),
  homepageComposition: HomepageSettingsSchema.nullable().optional(),

  tagIds: TagIdsSchema.removeDefault().optional(),
});

export type PageUpdateInput = Omit<z.infer<typeof PageUpdateSchema>, "tagIds">;

/** Bulk Publish, Move to draft and Add tag over the selected rows of one list. */
const bulkContentItems = z
  .array(
    z.object({
      id: z.string().trim().min(1).max(191),
      expectedVersion: z.number().int().min(0).max(2_147_483_646),
    }),
  )
  .min(1)
  .max(100)
  .refine(
    (items) => new Set(items.map(({ id }) => id)).size === items.length,
    "Each content item may appear once",
  );

export const BulkContentCommandSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("publish"),
    items: bulkContentItems,
  }),
  z.strictObject({
    action: z.literal("draft"),
    items: bulkContentItems,
  }),
  z.strictObject({
    action: z.literal("addTag"),
    items: bulkContentItems,
    tagId: z.string().trim().min(1).max(191),
  }),
]);
export type BulkContentCommand = z.infer<typeof BulkContentCommandSchema>;

export const BulkContentResultSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      outcome: z.enum(["updated", "unchanged", "failed"]),
      code: z.string().optional(),
    }),
  ),
});
export type BulkContentResult = z.infer<typeof BulkContentResultSchema>;

export const unsupportedMediaAnimationIssue =
  "validation.unsupportedMediaAnimation";

export const ValidationIssueCodeSchema = z.enum([
  "validation.invalidType",
  "validation.invalidFormat",
  "validation.invalidValue",
  "validation.tooSmall",
  "validation.tooBig",
  "validation.unrecognizedFields",
  "validation.pageDocumentTooLarge",
  "validation.duplicateBlockId",
  unsupportedMediaAnimationIssue,
]);

export const protectedSystemPageConflict = "PROTECTED_SYSTEM_PAGE_IDENTITY";

export const ApiErrorSchema = z.object({
  code: z.string().optional(),
  error: z.string(),
  issues: z
    .array(
      z.object({
        path: z.string().nullable(),
        message: z.string(),
        code: z.string().optional(),
      }),
    )
    .optional(),
});
export const TagSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});
export const TagWithUsageSchema = TagSchema.extend({
  usedCount: z.number().int().nonnegative(),
});
const publicationState = z.enum([
  "DRAFT",
  "PUBLISHED",
  "SCHEDULED",
  "MISSING_DATE",
]);
const date = z.iso.datetime({ offset: true });
const nullableString = z.string().nullable();
const editorialFields = {
  workingVersion: z.number().int().nonnegative(),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: z.string(),
  title: z.string(),
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  content: RichBlocksSchema,
  tags: z.array(TagSchema),
  pageDocument: PageDocumentSchema.nullable().optional(),
  createdAt: date.optional(),
  updatedAt: date.optional(),
  authorName: nullableString.optional(),
};
const listingKind = z.enum(["POSTS", "PRODUCTS", "EVENTS"]).nullable();
export const EditorialPostSchema = z.object({
  ...editorialFields,
  excerpt: RichBlocksSchema,
  publishedAt: date.nullable(),
  cover: EditorImageSchema.nullable(),
});
export const EditorialPageSchema = z.object({
  ...editorialFields,
  // Present for the Home layout only; null for every other page.
  homepageComposition: HomepageSettingsSchema.nullable().optional(),
  homepageReferences: AdminHomepageSettingsSchema.shape.references
    .nullable()
    .optional(),
  cover: EditorImageSchema.nullable().optional(),
  gallery: z.array(EditorImageSchema).optional(),
  publishedAt: date.nullable(),
  type: ContentLayoutSchema,
  parentId: nullableString,
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  listingKind,
  listingTaxonomyId: nullableString,
  listingTag: TagSchema.nullable().optional(),
  eventStart: date.nullable(),
  eventEnd: date.nullable(),
  eventLocation: nullableString,
  registrationUrl: nullableString,
  redirectTo: nullableString,
});
export type EditorialPost = z.infer<typeof EditorialPostSchema>;
export type EditorialPage = z.infer<typeof EditorialPageSchema>;
export const ContentListFiltersSchema = z.object({
  q: z.string().trim().max(200).optional(),
  direction: z.enum(["asc", "desc"]).optional(),
  status: z
    .enum(["DRAFT", "PUBLISHED", "SCHEDULED", "MISSING_DATE"])
    .optional(),
  sort: z
    .enum(["title", "author", "createdAt", "updatedAt", "publishedAt"])
    .optional(),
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

export const ContentRecordSchema = z.object({
  workingVersion: z.number().int().nonnegative(),
  id: z.string(),
  type: z.enum(["PAGE", "POST"]),
  status: z.enum(["DRAFT", "PUBLISHED"]),
  slug: z.string(),
  title: z.string(),
  excerpt: nullableString,
  content: z.string(),
  layout: ContentLayoutSchema,
  coverId: nullableString,
  authorId: nullableString,
  publishedAt: date.nullable(),
  inHeaderMenu: z.boolean(),
  inFooterMenu: z.boolean(),
  parentId: nullableString,
  listingKind,
  listingTaxonomyId: nullableString,
  eventStart: date.nullable(),
  eventEnd: date.nullable(),
  eventLocation: nullableString,
  registrationUrl: nullableString,
  redirectTo: nullableString,
  viewCount: z.number().int(),
  uniqueViewCount: z.number().int(),
  likeCount: z.number().int(),
  lastViewedAt: date.nullable(),
  createdAt: date,
  updatedAt: date,
});
export const PublicCoverSchema = z
  .strictObject({
    url: z.string().regex(/^\/(?!\/)/),
    alt: z.string(),
    decorative: z.literal(true).optional(),
    gif: z.literal(true).optional(),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
    variants: z.array(ImageVariantSchema).optional(),
  })
  .nullable();

export const PublicTaxonomySchema = z.strictObject({
  type: z.enum(["TAG", "CATEGORY"]),
  slug: z.string(),
  name: z.string(),
});
export const PublicTaxonomyParamsSchema = z.strictObject({
  type: z.enum(["TAG", "CATEGORY"]),
  slug: z
    .string()
    .refine((slug) => slug === slug.trim())
    .pipe(ContentSlugSchema),
});

const publicSummary = {
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  publishedAt: date,
  author: z.strictObject({ name: z.string() }).nullable(),
  taxonomies: z.array(PublicTaxonomySchema),
};
// Optional so older payloads still parse; present for every post in current responses.
const readingTime = z.number().int().positive().nullable().optional();
export const PublicPostSummarySchema = z.strictObject({
  ...publicSummary,
  readingMinutes: readingTime,
  // Optional so older payloads still parse; null or absent means no label.
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  cover: PublicCoverSchema.optional(),
});
export const PublicContentSchema = z.strictObject({
  canonicalPath: z.string().startsWith("/").optional(),
  editorialLabel: EditorialLabelSchema.nullable().optional(),
  pageType: PageTypeSchema.optional(),
  gallery: z.array(GalleryImageSchema).max(maxGalleryImages).optional(),
  gifMediaIds: z.array(MediaIdSchema).optional(),
  contentMedia: z
    .array(
      z.object({
        id: MediaIdSchema,
        width: z.number().int().nullable(),
        height: z.number().int().nullable(),
        variants: z.array(ImageVariantSchema),
      }),
    )
    .optional(),
  postsFilter: PublicTaxonomyParamsSchema.optional(),
  pageDocument: PageDocumentSchema.nullable().optional(),
  ...publicSummary,
  intro: RichDocumentSchema.optional(),
  content: RichDocumentSchema,
  cover: PublicCoverSchema,
});

export const PublicContentIndexQuerySchema = z.object({
  kind: z.enum(["PAGE", "POST"]).optional(),
  taxonomyId: z.string().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export const PublicContentIndexSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      type: z.enum(["PAGE", "POST"]),
      canonicalPath: z.string().startsWith("/").optional(),
      slug: ContentSlugSchema,
      title: z.string(),
      updatedAt: z.iso.datetime(),
    }),
  ),
  hasMore: z.boolean(),
});
export const PublicPostBatchSchema = z.strictObject({
  posts: z.array(PublicPostSummarySchema),
  hasMore: z.boolean(),
  // Total published posts matching the request filter, for numbered pagination.
  total: z.number().int().nonnegative(),
});
/** The stories immediately before (newer) and after (older) a published post, in list order. */
export const PublicPostNeighboursSchema = z.strictObject({
  newer: z.strictObject({ slug: z.string(), title: z.string() }).nullable(),
  older: z.strictObject({ slug: z.string(), title: z.string() }).nullable(),
});
export const PublicTaxonomyBatchSchema = PublicPostBatchSchema.extend({
  taxonomy: PublicTaxonomySchema,
});
/** A taxonomy definition with the number of publicly visible posts assigned to it. */
const PublicTaxonomyDirectoryEntrySchema = (type: "TAG" | "CATEGORY") =>
  PublicTaxonomySchema.extend({
    type: z.literal(type),
    slug: PublicTaxonomyParamsSchema.shape.slug,
    postCount: z.number().int().min(1),
  });
export const PublicTagBatchSchema = z.strictObject({
  tags: z
    .array(PublicTaxonomyDirectoryEntrySchema("TAG"))
    .max(MAX_POSTS_PER_PAGE),
  hasMore: z.boolean(),
  total: z.number().int().nonnegative(),
});
export const PublicCategoryBatchSchema = z.strictObject({
  categories: z
    .array(PublicTaxonomyDirectoryEntrySchema("CATEGORY"))
    .max(MAX_POSTS_PER_PAGE),
  hasMore: z.boolean(),
  total: z.number().int().nonnegative(),
});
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

export const NavigationLocationSchema = z.enum(["header", "footer", "sidebar"]);
export const maxMenuItems = 200;
export const maxMenuDepth = 5;

export const NavigationHrefSchema = z
  .string()
  .max(2048)
  .refine((href) => {
    if (/[\\\s]/.test(href)) {
      return false;
    }

    if (href.startsWith("/")) {
      return !href.startsWith("//");
    }

    if (!/^https?:\/\//i.test(href)) {
      return false;
    }

    const url = URL.parse(href);

    return Boolean(url && !url.username && !url.password);
  });

export const NavigationItemSchema = z.strictObject({
  id: z.string().min(1).max(128),
  parentId: z.string().min(1).max(128).nullable(),
  kind: z.enum(["content", "taxonomy", "external", "internal", "group"]),
  label: z.string().trim().max(160),
  value: z.string().trim().max(2048),
  newTab: z.boolean(),
  visible: z.boolean().default(true),
});

export const NavigationMenuInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  locations: z.array(NavigationLocationSchema).max(3),
  items: z.array(NavigationItemSchema).max(maxMenuItems),
});

export const NavigationMenuSchema = NavigationMenuInputSchema.extend({
  id: z.string(),
  version: z.number().int().nonnegative(),
});

export const NavigationMenuListSchema = z.array(NavigationMenuSchema);

export const PublicMenuItemSchema = z.strictObject({
  parent: z.number().int().nonnegative().nullable(),
  label: z.string(),
  href: NavigationHrefSchema.nullable(),
  newTab: z.boolean(),
});

export const PublicMenusSchema = z.strictObject({
  header: z.array(PublicMenuItemSchema).max(maxMenuItems),
  footer: z.array(PublicMenuItemSchema).max(maxMenuItems),
  sidebar: z.array(PublicMenuItemSchema).max(maxMenuItems),
});

export type NavigationMenuInput = z.input<typeof NavigationMenuInputSchema>;
export type NavigationItemInput = z.input<typeof NavigationItemSchema>;
export type PublicMenuItem = z.infer<typeof PublicMenuItemSchema>;
const existingMenu = z.strictObject({
  id: z.string().min(1).max(128),
  version: z.number().int().nonnegative(),
});
export const NavigationMenuMutationSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    menu: NavigationMenuInputSchema,
  }),
  existingMenu.extend({
    action: z.literal("update"),
    menu: NavigationMenuInputSchema,
  }),
  existingMenu.extend({ action: z.literal("delete") }),
]);

const hierarchyPageId = z.string().min(1).max(128);
export const PageHierarchyMutationSchema = z.strictObject({
  id: hierarchyPageId,
  parentId: hierarchyPageId.nullable(),
  siblingOrder: z.number().int().min(0).max(1000000),
  previousParentId: hierarchyPageId.nullable(),
  previousSiblingOrder: z.number().int().nonnegative(),
});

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
