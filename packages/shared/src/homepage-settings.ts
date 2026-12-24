import { z } from "zod";

/** Limits for editorial homepage selections. Enforced on save and bounded again on read. */
export const HOMEPAGE_LIMITS = {
  carouselSlides: { min: 1, max: 6, default: 3 },
  carouselPicks: 6,
  featuredPicks: 5,
  latestStories: { min: 1, max: 24, default: 6 },
  categorySections: 6,
  categoryStories: 4,
  tickerHeadlines: 12,
  announcementText: 300,
  announcementLinkLabel: 60,
  announcementUrl: 2000,
} as const;

/** Published post identifiers, unique within one list. Duplicates are rejected, never merged. */
function uniqueIds(max: number) {
  return z
    .array(z.string().min(1).max(64))
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate selection",
    });
}

const SelectionModeSchema = z.enum(["automatic", "manual"]);

/** Featured layouts of the Magazine V35 template. Minimal V40 shows one featured story and ignores them. */
export const FEATURED_LAYOUTS = ["lead", "balanced", "briefs"] as const;
export type FeaturedLayout = (typeof FEATURED_LAYOUTS)[number];

/**
 * The optional sections, in the order an editor can arrange them. Each appears exactly once in
 * `order`. The base content (latest stories or a selected page) is not an entry in this list.
 */
export const HOMEPAGE_SECTION_KEYS = [
  "carousel",
  "featured",
  "categories",
  "ticker",
] as const;
export type HomepageSectionKey = (typeof HOMEPAGE_SECTION_KEYS)[number];

/**
 * Which public templates render each homepage section or control. Sections a template does not
 * support are never sent to that template, and their configuration is kept for when they are
 * supported again.
 */
export const HOMEPAGE_SECTION_SUPPORT = {
  carousel: ["minimal", "magazine"],
  featured: ["minimal", "magazine"],
  // Minimal V40 shows one featured story and ignores the layout choice.
  featuredLayout: ["magazine"],
  categories: ["magazine"],
  ticker: ["magazine"],
} as const;

export type HomepageSection = keyof typeof HOMEPAGE_SECTION_SUPPORT;
export type HomepageTemplate =
  (typeof HOMEPAGE_SECTION_SUPPORT)[HomepageSection][number];

/** Whether the public template renders a homepage section or control. Admin reads this, not its own copy. */
export function homepageSectionSupported(
  section: HomepageSection,
  template: HomepageTemplate,
): boolean {
  const supported: readonly HomepageTemplate[] =
    HOMEPAGE_SECTION_SUPPORT[section];

  return supported.includes(template);
}

export const DEFAULT_HOMEPAGE_BASE_LATEST = {
  limit: HOMEPAGE_LIMITS.latestStories.default,
  excludeDisplayed: true,
} as const;

/**
 * The base content under the optional sections. `latest` lists published stories; `page` shows the
 * body of one published standard page. A page is required in page mode and never set otherwise.
 */
export const HomepageBaseSchema = z
  .strictObject({
    mode: z.enum(["latest", "page"]).default("latest"),
    pageId: z.string().min(1).max(64).nullable().default(null),
    latest: z
      .strictObject({
        limit: z
          .number()
          .int()
          .min(HOMEPAGE_LIMITS.latestStories.min)
          .max(HOMEPAGE_LIMITS.latestStories.max)
          .default(HOMEPAGE_LIMITS.latestStories.default),
        // Stories already shown in an enabled section are skipped when possible.
        excludeDisplayed: z.boolean().default(true),
      })
      .default({ ...DEFAULT_HOMEPAGE_BASE_LATEST }),
  })
  .refine((base) => (base.mode === "page") === (base.pageId !== null), {
    message: "A selected page is required in page mode, and only in page mode",
    path: ["pageId"],
  });

export const DEFAULT_HOMEPAGE_BASE = {
  mode: "latest",
  pageId: null,
  latest: { ...DEFAULT_HOMEPAGE_BASE_LATEST },
} as const;

const SectionOrderSchema = z
  .array(z.enum(HOMEPAGE_SECTION_KEYS))
  .length(HOMEPAGE_SECTION_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length, {
    message: "Each section appears once in the order",
  });

export const HomepageSettingsSchema = z.strictObject({
  base: HomepageBaseSchema.default(DEFAULT_HOMEPAGE_BASE),
  // Display order of the enabled optional sections. Sections render above the base content.
  order: SectionOrderSchema.default([...HOMEPAGE_SECTION_KEYS]),
  carousel: z
    .strictObject({
      // Section switch. Per-template visibility below is kept separately so each template keeps its own choice.
      enabled: z.boolean().default(false),
      visibleOn: z
        .strictObject({
          minimal: z.boolean().default(false),
          magazine: z.boolean().default(true),
        })
        .default({ minimal: false, magazine: true }),
      mode: SelectionModeSchema.default("automatic"),
      slides: z
        .number()
        .int()
        .min(HOMEPAGE_LIMITS.carouselSlides.min)
        .max(HOMEPAGE_LIMITS.carouselSlides.max)
        .default(HOMEPAGE_LIMITS.carouselSlides.default),
      // Published posts and standard or gallery pages, in carousel order. Manual mode only.
      contentIds: uniqueIds(HOMEPAGE_LIMITS.carouselPicks).default([]),
    })
    .default({
      enabled: false,
      visibleOn: { minimal: false, magazine: true },
      mode: "automatic",
      slides: HOMEPAGE_LIMITS.carouselSlides.default,
      contentIds: [],
    }),
  featured: z
    .strictObject({
      enabled: z.boolean().default(false),
      mode: SelectionModeSchema.default("automatic"),
      postIds: uniqueIds(HOMEPAGE_LIMITS.featuredPicks).default([]),
      layout: z.enum(FEATURED_LAYOUTS).default("lead"),
    })
    .default({
      enabled: false,
      mode: "automatic",
      postIds: [],
      layout: "lead",
    }),
  categories: z
    .strictObject({
      enabled: z.boolean().default(false),
      categoryIds: uniqueIds(HOMEPAGE_LIMITS.categorySections).default([]),
    })
    .default({ enabled: false, categoryIds: [] }),
  ticker: z
    .strictObject({
      enabled: z.boolean().default(false),
      postIds: uniqueIds(HOMEPAGE_LIMITS.tickerHeadlines).default([]),
    })
    .default({ enabled: false, postIds: [] }),
});

export type HomepageSettings = z.infer<typeof HomepageSettingsSchema>;

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings =
  HomepageSettingsSchema.parse({});

function isHttpUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export const AnnouncementSettingsSchema = z
  .strictObject({
    enabled: z.boolean().default(false),
    text: z.string().trim().max(HOMEPAGE_LIMITS.announcementText).default(""),
    linkLabel: z
      .string()
      .trim()
      .max(HOMEPAGE_LIMITS.announcementLinkLabel)
      .default(""),
    linkUrl: z
      .string()
      .trim()
      .max(HOMEPAGE_LIMITS.announcementUrl)
      .default("")
      .refine((value) => value === "" || isHttpUrl(value), {
        message: "Invalid destination URL",
      }),
    dismissible: z.boolean().default(true),
  })
  .refine((value) => !value.enabled || value.text.length > 0, {
    message: "Announcement text is required",
    path: ["text"],
  })
  .refine((value) => (value.linkLabel === "") === (value.linkUrl === ""), {
    message: "A link needs both a label and a destination",
    path: ["linkUrl"],
  });

export type AnnouncementSettings = z.infer<typeof AnnouncementSettingsSchema>;

export const DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = {
  enabled: false,
  text: "",
  linkLabel: "",
  linkUrl: "",
  dismissible: true,
};

/**
 * Stored JSON is untrusted at read time. Invalid or partial data, including composition saved in
 * the earlier shape, falls back to defaults instead of breaking the public site.
 */
export function readHomepageSettings(value: unknown): HomepageSettings {
  const parsed = HomepageSettingsSchema.safeParse(value ?? {});

  return parsed.success ? parsed.data : DEFAULT_HOMEPAGE_SETTINGS;
}

export function readAnnouncementSettings(value: unknown): AnnouncementSettings {
  const parsed = AnnouncementSettingsSchema.safeParse(value ?? {});

  return parsed.success ? parsed.data : DEFAULT_ANNOUNCEMENT_SETTINGS;
}

/**
 * Admin response: the configuration plus labels for every referenced story, page and category.
 * `available` is false for a story or page that is no longer publicly visible, so the editor can
 * show it as unavailable instead of silently dropping it.
 */
export const AdminHomepageReferencesSchema = z.strictObject({
  // Stories and carousel pages. Carousel entries may be pages; other sections accept posts only.
  posts: z.array(
    z.strictObject({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      available: z.boolean(),
      contentType: z.enum(["POST", "STANDARD", "GALLERY"]),
      cover: z
        .object({
          id: z.string(),
          url: z.string(),
          alt: z.string().nullable(),
          mime: z.string(),
          width: z.number().int().nullable(),
          height: z.number().int().nullable(),
        })
        .nullable(),
    }),
  ),
  categories: z.array(
    z.strictObject({ id: z.string(), name: z.string(), slug: z.string() }),
  ),
  // The selected base page, when the base is a page; null otherwise or when it no longer exists.
  basePage: z
    .strictObject({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      available: z.boolean(),
    })
    .nullable(),
});

export const AdminHomepageSettingsSchema = z.strictObject({
  settings: HomepageSettingsSchema,
  references: AdminHomepageReferencesSchema,
});

export type AdminHomepageSettings = z.infer<typeof AdminHomepageSettingsSchema>;

/**
 * Public view of the announcement: present only when enabled with text. Empty link fields become
 * null, so templates render a link only when it is complete.
 */
export function publicAnnouncementOf(settings: AnnouncementSettings) {
  if (!settings.enabled || !settings.text) {
    return null;
  }

  return {
    text: settings.text,
    linkLabel: settings.linkLabel || null,
    linkUrl: settings.linkUrl || null,
    dismissible: settings.dismissible,
  };
}

/** Request body for resolving an unsaved Home page composition for one public template. */
export const HomepageDraftPreviewSchema = z.strictObject({
  template: z.enum(["minimal", "magazine"]),
  composition: HomepageSettingsSchema,
});
