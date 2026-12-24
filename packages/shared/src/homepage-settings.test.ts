import { describe, expect, it } from "vitest";

import { EditorialPageSchema } from "./contracts/editorial";
import {
  AnnouncementSettingsSchema,
  DEFAULT_HOMEPAGE_SETTINGS,
  HOMEPAGE_LIMITS,
  HomepageSettingsSchema,
  homepageSectionSupported,
  readAnnouncementSettings,
  readHomepageSettings,
} from "./homepage-settings";

describe("homepage settings", () => {
  it("defaults to the latest stories as base and to every optional section switched off", () => {
    expect(DEFAULT_HOMEPAGE_SETTINGS).toEqual({
      base: {
        mode: "latest",
        pageId: null,
        latest: { limit: 6, excludeDisplayed: true },
      },
      order: ["carousel", "featured", "categories", "ticker"],
      carousel: {
        enabled: false,
        visibleOn: { minimal: false, magazine: true },
        mode: "automatic",
        slides: 3,
        contentIds: [],
      },
      featured: {
        enabled: false,
        mode: "automatic",
        postIds: [],
        layout: "lead",
      },
      categories: { enabled: false, categoryIds: [] },
      ticker: { enabled: false, postIds: [] },
    });
  });

  it("rejects duplicate selections instead of silently merging them", () => {
    expect(
      HomepageSettingsSchema.safeParse({
        featured: { mode: "manual", postIds: ["a", "a"] },
      }).success,
    ).toBe(false);
  });

  it("bounds selections and slide counts", () => {
    expect(
      HomepageSettingsSchema.safeParse({
        carousel: { slides: HOMEPAGE_LIMITS.carouselSlides.max + 1 },
      }).success,
    ).toBe(false);
    expect(
      HomepageSettingsSchema.safeParse({
        ticker: {
          enabled: true,
          postIds: Array.from(
            { length: HOMEPAGE_LIMITS.tickerHeadlines + 1 },
            (_, index) => `post-${index}`,
          ),
        },
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields so configuration cannot carry hidden data", () => {
    expect(
      HomepageSettingsSchema.safeParse({ hidden: { postIds: ["x"] } }).success,
    ).toBe(false);
  });

  it("falls back to defaults when stored configuration is invalid", () => {
    expect(readHomepageSettings({ featured: { mode: "bogus" } })).toEqual(
      DEFAULT_HOMEPAGE_SETTINGS,
    );
    expect(readHomepageSettings(null)).toEqual(DEFAULT_HOMEPAGE_SETTINGS);
  });
});

describe("homepage base content", () => {
  it("requires a selected page in page mode and forbids one in latest mode", () => {
    expect(
      HomepageSettingsSchema.safeParse({ base: { mode: "page" } }).success,
    ).toBe(false);
    expect(
      HomepageSettingsSchema.safeParse({
        base: { mode: "latest", pageId: "about" },
      }).success,
    ).toBe(false);
    expect(
      HomepageSettingsSchema.safeParse({
        base: { mode: "page", pageId: "about" },
      }).success,
    ).toBe(true);
  });

  it("bounds the latest list that forms the base", () => {
    expect(
      HomepageSettingsSchema.safeParse({
        base: { latest: { limit: HOMEPAGE_LIMITS.latestStories.max + 1 } },
      }).success,
    ).toBe(false);
  });

  it("no longer accepts latest as a section, because it is the base", () => {
    expect(
      HomepageSettingsSchema.safeParse({
        latest: { enabled: true, limit: 6, excludeDisplayed: true },
      }).success,
    ).toBe(false);
  });
});

describe("homepage section order", () => {
  it("accepts each optional section exactly once in any order", () => {
    expect(
      HomepageSettingsSchema.safeParse({
        order: ["ticker", "categories", "featured", "carousel"],
      }).success,
    ).toBe(true);
  });

  it.each([
    ["a section is missing", ["carousel", "featured", "categories"]],
    ["a section is repeated", ["carousel", "carousel", "featured", "ticker"]],
    [
      "an unknown section is named",
      ["carousel", "featured", "categories", "latest"],
    ],
  ])("rejects an order where %s", (_case, order) => {
    expect(HomepageSettingsSchema.safeParse({ order }).success).toBe(false);
  });
});

describe("earlier composition shape", () => {
  it("is not read as the current shape, so it falls back to the defaults", () => {
    expect(
      readHomepageSettings({
        carousel: { enabled: true, mode: "manual", postIds: ["post-a"] },
        latest: { enabled: true, limit: 6, excludeDisplayed: true },
      }),
    ).toEqual(DEFAULT_HOMEPAGE_SETTINGS);
  });
});

describe("editorial read of the earlier composition shape", () => {
  it("reads a stored composition in the earlier shape as the defaults, while writes stay strict", () => {
    const stored = {
      latest: { enabled: true, limit: 6, excludeDisplayed: true },
    };

    expect(EditorialPageSchema.shape.homepageComposition.parse(stored)).toEqual(
      DEFAULT_HOMEPAGE_SETTINGS,
    );
    expect(HomepageSettingsSchema.safeParse(stored).success).toBe(false);
  });
});

describe("announcement settings", () => {
  it("requires text when enabled and a complete link when a link is given", () => {
    expect(
      AnnouncementSettingsSchema.safeParse({ enabled: true }).success,
    ).toBe(false);
    expect(
      AnnouncementSettingsSchema.safeParse({
        enabled: true,
        text: "Maintenance tonight",
        linkLabel: "Details",
      }).success,
    ).toBe(false);
    expect(
      AnnouncementSettingsSchema.safeParse({
        enabled: true,
        text: "Maintenance tonight",
        linkLabel: "Details",
        linkUrl: "https://example.test/status",
      }).success,
    ).toBe(true);
  });

  it("accepts only http and https destinations", () => {
    for (const linkUrl of [
      "javascript:alert(1)",
      "/relative",
      "data:text/html,x",
    ]) {
      expect(
        AnnouncementSettingsSchema.safeParse({
          enabled: true,
          text: "Notice",
          linkLabel: "Open",
          linkUrl,
        }).success,
      ).toBe(false);
    }
  });

  it("is disabled and dismissible by default, and invalid stored data falls back", () => {
    expect(readAnnouncementSettings(undefined)).toEqual({
      enabled: false,
      text: "",
      linkLabel: "",
      linkUrl: "",
      dismissible: true,
    });
    expect(readAnnouncementSettings({ enabled: true, text: "" }).enabled).toBe(
      false,
    );
  });
});

describe("homepage section support", () => {
  it("lists the Magazine-only sections and controls exactly once per template", () => {
    expect(homepageSectionSupported("categories", "minimal")).toBe(false);
    expect(homepageSectionSupported("categories", "magazine")).toBe(true);
    expect(homepageSectionSupported("ticker", "minimal")).toBe(false);
    expect(homepageSectionSupported("ticker", "magazine")).toBe(true);
    expect(homepageSectionSupported("featuredLayout", "minimal")).toBe(false);
    expect(homepageSectionSupported("featuredLayout", "magazine")).toBe(true);
  });

  it("keeps the shared sections on both templates", () => {
    for (const template of ["minimal", "magazine"] as const) {
      expect(homepageSectionSupported("carousel", template)).toBe(true);
      expect(homepageSectionSupported("featured", template)).toBe(true);
    }
  });
});
