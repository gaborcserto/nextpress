import { describe, expect, it } from "vitest";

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
  it("defaults to automatic selection with no optional sections", () => {
    expect(DEFAULT_HOMEPAGE_SETTINGS).toEqual({
      carousel: {
        enabled: true,
        visibleOn: { minimal: false, magazine: true },
        mode: "automatic",
        slides: 3,
        contentIds: [],
      },
      featured: {
        enabled: true,
        mode: "automatic",
        postIds: [],
        layout: "lead",
      },
      latest: { enabled: true, limit: 6, excludeDisplayed: true },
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

describe("carousel content references", () => {
  it("reads legacy carousel postIds as contentIds in the same order", () => {
    const settings = readHomepageSettings({
      carousel: { mode: "manual", slides: 3, postIds: ["post-b", "post-a"] },
    });

    expect(settings.carousel.contentIds).toEqual(["post-b", "post-a"]);
  });

  it("keeps contentIds when a composition has both keys", () => {
    const settings = readHomepageSettings({
      carousel: {
        mode: "manual",
        slides: 3,
        contentIds: ["page-1"],
        postIds: ["post-old"],
      },
    });

    expect(settings.carousel.contentIds).toEqual(["page-1"]);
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
      expect(homepageSectionSupported("latest", template)).toBe(true);
    }
  });
});
