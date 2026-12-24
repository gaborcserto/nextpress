import {
  DEFAULT_HOMEPAGE_SETTINGS,
  HomepageSettingsSchema,
} from "@nextpress/shared/homepage-settings";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  id: string;
  slug: string;
  title: string;
  publishedAt: Date;
  categories: string[];
};

const {
  findPublishedPageSlides,
  findPublishedPostSummaries,
  pageFindFirst,
  readHomepage,
  readAnnouncement,
  taxonomyFindMany,
} = vi.hoisted(() => ({
  pageFindFirst: vi.fn(),
  findPublishedPageSlides: vi.fn(
    async (_args: { ids: string[] }) =>
      [] as Array<{ id: string; slide: unknown }>,
  ),
  findPublishedPostSummaries: vi.fn(),
  readHomepage: vi.fn(),
  readAnnouncement: vi.fn(),
  taxonomyFindMany: vi.fn(),
}));

vi.mock("@nextpress/db", () => ({
  prisma: {
    taxonomy: { findMany: taxonomyFindMany },
    page: { findFirst: pageFindFirst },
  },
}));
vi.mock("@/lib/settings/homepage-settings.server", () => ({
  readPublishedHomepageComposition: readHomepage,
  readStoredAnnouncementSettings: readAnnouncement,
}));
vi.mock("./public-listings.server", () => ({
  findPublishedPageSlides,
  findPublishedPostSummaries,
}));

import { getPublishedHomepage } from "./homepage.server";

// Published stories in publication order (newest first), as the real query returns them.
const stories: Row[] = Array.from({ length: 12 }, (_, index) => ({
  id: `post-${index}`,
  slug: `story-${index}`,
  title: `Story ${index}`,
  publishedAt: new Date(2026, 0, 12 - index),
  categories: index % 2 === 0 ? ["cat-design"] : ["cat-news"],
}));

function summaryOf(row: Row) {
  return {
    slug: row.slug,
    title: row.title,
    summary: "",
    publishedAt: row.publishedAt.toISOString(),
    author: null,
    taxonomies: [],
    cover: null,
  };
}

function fakeQuery({
  ids,
  taxonomyId,
  take,
}: {
  ids?: string[];
  taxonomyId?: string;
  take: number;
}) {
  const matches = stories.filter((row) => {
    if (ids && !ids.includes(row.id)) {
      return false;
    }

    if (taxonomyId && !row.categories.includes(taxonomyId)) {
      return false;
    }

    return true;
  });

  if (ids) {
    return matches
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      .map((row) => ({ id: row.id, summary: summaryOf(row) }));
  }

  return matches
    .slice(0, take)
    .map((row) => ({ id: row.id, summary: summaryOf(row) }));
}

// Carousel and featured stay on in these cases unless a case switches them off; the schema default is off.
function settings(overrides: Record<string, unknown> = {}) {
  const merged: Record<string, unknown> = { ...overrides };

  for (const key of ["carousel", "featured"]) {
    const value = overrides[key];

    merged[key] = {
      enabled: true,
      ...(typeof value === "object" && value !== null ? value : {}),
    };
  }

  return HomepageSettingsSchema.parse(merged);
}

beforeEach(() => {
  vi.resetAllMocks();
  findPublishedPostSummaries.mockImplementation(async (args) =>
    fakeQuery(args),
  );
  readAnnouncement.mockResolvedValue({
    enabled: false,
    text: "",
    linkLabel: "",
    linkUrl: "",
    dismissible: true,
  });
  readHomepage.mockResolvedValue(settings());
  taxonomyFindMany.mockResolvedValue([
    { id: "cat-design", slug: "design", name: "Design" },
    { id: "cat-news", slug: "news", name: "News" },
  ]);
  pageFindFirst.mockResolvedValue(null);
});

describe("automatic selection", () => {
  it("fills carousel, then featured without repeats, then latest without repeats", async () => {
    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.carousel.map((story) => story.slug)).toEqual([
      "story-0",
      "story-1",
      "story-2",
    ]);
    expect(home.featured.map((story) => story.slug)).toEqual([
      "story-3",
      "story-4",
      "story-5",
    ]);
    expect(home.latest.map((story) => story.slug)).toEqual([
      "story-6",
      "story-7",
      "story-8",
      "story-9",
      "story-10",
      "story-11",
    ]);
  });

  it("never repeats a displayed story when too few unique stories remain", async () => {
    readHomepage.mockResolvedValue(
      settings({
        base: { latest: { limit: 6, excludeDisplayed: true } },
      }),
    );
    // Seven stories: the carousel (3) and featured (3) show six, leaving one eligible story.
    stories.splice(0, stories.length, ...stories.slice(0, 7));

    const home = await getPublishedHomepage("magazine", new Date());

    const shown = [...home.carousel, ...home.featured, ...home.latest].map(
      ({ slug }) => slug,
    );

    expect(home.latest.map(({ slug }) => slug)).toEqual(["story-6"]);
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("does not exclude posts because a Page slide is in the carousel", async () => {
    findPublishedPageSlides.mockImplementation(
      async ({ ids }: { ids: string[] }) =>
        ids.includes("page-1")
          ? [
              {
                id: "page-1",
                slide: {
                  kind: "PAGE" as const,
                  slug: "about",
                  title: "About",
                  layout: "STANDARD" as const,
                },
              },
            ]
          : [],
    );
    readHomepage.mockResolvedValue(
      settings({
        carousel: { mode: "manual", slides: 1, contentIds: ["page-1"] },
        featured: { enabled: false },
        base: { latest: { limit: 6, excludeDisplayed: true } },
      }),
    );

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.carousel.map(({ kind }) => kind)).toEqual(["PAGE"]);
    expect(home.latest).toHaveLength(6);
  });

  it("keeps the latest list complete when exclusion is off, repeating what other sections show", async () => {
    readHomepage.mockResolvedValue(
      settings({ base: { latest: { limit: 6, excludeDisplayed: false } } }),
    );

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.latest).toHaveLength(6);
  });
});

afterEach(() => {
  stories.splice(0, stories.length, ...buildStories());
});

describe("manual selection", () => {
  it("honours the chosen order and drops stories that are no longer public", async () => {
    readHomepage.mockResolvedValue(
      settings({
        carousel: {
          mode: "manual",
          slides: 3,
          contentIds: ["post-5", "gone", "post-2"],
        },
      }),
    );

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.carousel.map((story) => story.slug)).toEqual([
      "story-5",
      "story-2",
    ]);
  });

  it("mixes posts and pages in the chosen order and marks each slide's kind", async () => {
    findPublishedPageSlides.mockImplementation(
      async ({ ids }: { ids: string[] }) =>
        ids.includes("page-1")
          ? [
              {
                id: "page-1",
                slide: {
                  kind: "PAGE" as const,
                  slug: "about",
                  title: "About",
                  layout: "STANDARD" as const,
                },
              },
            ]
          : [],
    );
    readHomepage.mockResolvedValue(
      settings({
        carousel: {
          mode: "manual",
          slides: 3,
          contentIds: ["page-1", "post-5", "gone"],
        },
      }),
    );

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.carousel.map(({ kind, slug }) => ({ kind, slug }))).toEqual([
      { kind: "PAGE", slug: "about" },
      { kind: "POST", slug: "story-5" },
    ]);
  });
});

describe("taxonomy sections and ticker", () => {
  it("omits categories that are disabled, deleted or have no visible stories", async () => {
    readHomepage.mockResolvedValue(
      settings({
        categories: {
          enabled: true,
          categoryIds: ["cat-design", "cat-missing"],
        },
      }),
    );
    taxonomyFindMany.mockResolvedValue([
      { id: "cat-design", slug: "design", name: "Design" },
    ]);

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.categories.map((section) => section.taxonomy.slug)).toEqual([
      "design",
    ]);
    expect(home.categories[0]?.posts.length).toBeGreaterThan(0);
  });

  it("builds the ticker only from manual selection and only when enabled", async () => {
    expect((await getPublishedHomepage("magazine", new Date())).ticker).toEqual(
      [],
    );

    readHomepage.mockResolvedValue(
      settings({ ticker: { enabled: true, postIds: ["post-9", "post-1"] } }),
    );

    expect((await getPublishedHomepage("magazine", new Date())).ticker).toEqual(
      [
        { slug: "story-9", title: "Story 9" },
        { slug: "story-1", title: "Story 1" },
      ],
    );
  });
});

describe("announcement", () => {
  it("is absent unless enabled with text, and exposes only public fields", async () => {
    expect(
      (await getPublishedHomepage("magazine", new Date())).announcement,
    ).toBeNull();

    readAnnouncement.mockResolvedValue({
      enabled: true,
      text: "Maintenance tonight",
      linkLabel: "",
      linkUrl: "",
      dismissible: false,
    });

    expect(
      (await getPublishedHomepage("magazine", new Date())).announcement,
    ).toEqual({
      text: "Maintenance tonight",
      linkLabel: null,
      linkUrl: null,
      dismissible: false,
    });
  });
});

function buildStories(): Row[] {
  return Array.from({ length: 12 }, (_, index) => ({
    id: `post-${index}`,
    slug: `story-${index}`,
    title: `Story ${index}`,
    publishedAt: new Date(2026, 0, 12 - index),
    categories: index % 2 === 0 ? ["cat-design"] : ["cat-news"],
  }));
}

describe("per-template sections", () => {
  it("shows the carousel only where the Home page enables it for the template", async () => {
    readHomepage.mockResolvedValue(
      settings({
        carousel: {
          ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
          enabled: true,
          visibleOn: { minimal: false, magazine: true },
        },
      }),
    );
    expect(
      (await getPublishedHomepage("minimal", new Date())).carousel,
    ).toEqual([]);
    expect(
      (await getPublishedHomepage("magazine", new Date())).carousel.length,
    ).toBeGreaterThan(0);
  });

  it("omits every section whose switch is off, while keeping the configuration", async () => {
    readHomepage.mockResolvedValue(
      settings({
        carousel: { ...DEFAULT_HOMEPAGE_SETTINGS.carousel, enabled: false },
        featured: {
          ...DEFAULT_HOMEPAGE_SETTINGS.featured,
          enabled: false,
          mode: "manual",
          postIds: ["post-1"],
        },
      }),
    );
    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.carousel).toEqual([]);
    expect(home.featured).toEqual([]);
    // The latest list is the base content, not a switchable section, so it still renders.
    expect(home.latest).toHaveLength(6);
  });

  it("never sends Magazine-only sections to the Minimal template", async () => {
    readHomepage.mockResolvedValue(
      settings({
        categories: { enabled: true, categoryIds: ["cat-design"] },
        ticker: { enabled: true, postIds: ["post-1"] },
      }),
    );
    const minimal = await getPublishedHomepage("minimal", new Date());

    expect(minimal.categories).toEqual([]);
    expect(minimal.ticker).toEqual([]);
  });

  it("passes the featured layout through for the Magazine template", async () => {
    readHomepage.mockResolvedValue(
      settings({
        featured: { ...DEFAULT_HOMEPAGE_SETTINGS.featured, layout: "briefs" },
      }),
    );

    expect(
      (await getPublishedHomepage("magazine", new Date())).featuredLayout,
    ).toBe("briefs");
  });
});

describe("base content and section order", () => {
  it("uses the latest stories as base by default and exposes no selected page", async () => {
    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.basePage).toBeNull();
    expect(home.latest).toHaveLength(6);
  });

  it("replaces the latest list with a selected published standard page", async () => {
    readHomepage.mockResolvedValue(
      settings({ base: { mode: "page", pageId: "about-page" } }),
    );
    pageFindFirst.mockResolvedValue({ slug: "about", title: "About us" });

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.basePage).toEqual({ slug: "about", title: "About us" });
    expect(home.latest).toEqual([]);
    expect(pageFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "about-page",
          type: "PAGE",
          layout: "STANDARD",
          status: "PUBLISHED",
        }),
      }),
    );
  });

  it("falls back to the latest stories when the selected page is no longer publishable", async () => {
    readHomepage.mockResolvedValue(
      settings({ base: { mode: "page", pageId: "unpublished-page" } }),
    );
    pageFindFirst.mockResolvedValue(null);

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.basePage).toBeNull();
    expect(home.latest).toHaveLength(6);
  });

  it("passes the chosen section order through unchanged", async () => {
    const order = ["ticker", "carousel", "featured", "categories"] as const;
    readHomepage.mockResolvedValue(settings({ order: [...order] }));

    const home = await getPublishedHomepage("magazine", new Date());

    expect(home.order).toEqual(order);
  });
});
