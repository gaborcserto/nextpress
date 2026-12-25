import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { DEFAULT_SITE_DATE_TIME } from "@nextpress/shared/site-date-time";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@nextpress/db", () => ({ prisma: { siteSettings: { findUnique } } }));

import { getPublicSiteSettings } from "./settings.server";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("public site settings boundary", () => {
  it("reads only public identity fields and excludes internal data from the result", async () => {
    findUnique.mockResolvedValue({
      siteName: " Example Publication ",
      siteDescription: " Independent reporting. ",
      postListingMode: "LOAD_MORE",
      postsPerPage: 25,
      timeZone: "Asia/Tokyo",
      dateFormat: "iso",
      timeFormat: "12h-seconds",
      id: "default",
      defaultUserRole: "ADMIN",
      siteUrl: "https://example.test",
      ogImageUrl: "https://example.test/cover.png",
      createdAt: new Date(),
      updatedAt: new Date(),
      oauthProviders: [
        { clientId: "private-client", clientSecret: "private-secret" },
      ],
      futurePrivateSetting: "private-value",
    });

    expect(await getPublicSiteSettings()).toEqual({
      dateTime: {
        timeZone: "Asia/Tokyo",
        dateFormat: "iso",
        timeFormat: "12h-seconds",
      },
      siteName: "Example Publication",
      siteDescription: "Independent reporting.",
      postListingMode: "LOAD_MORE",
      postsPerPage: 25,
      appearance: DEFAULT_APPEARANCE,
      announcement: null,
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "default" },
      select: {
        websiteTemplate: true,
        templateSettings: true,
        colorMode: true,
        siteName: true,
        siteDescription: true,
        postListingMode: true,
        postsPerPage: true,
        timeZone: true,
        dateFormat: true,
        timeFormat: true,
        announcementSettings: true,
        discoverySettings: true,
      },
    });
  });

  it.each([
    null,
    {
      siteName: "NextPress",
      siteDescription: null,
      postListingMode: "PAGINATION",
      postsPerPage: 10,
    },
    {
      siteName: "",
      siteDescription: "",
      postListingMode: "PAGINATION",
      postsPerPage: 10,
    },
    {
      siteName: "  ",
      siteDescription: "  ",
      postListingMode: "PAGINATION",
      postsPerPage: 10,
    },
  ])(
    "uses existing identity defaults for missing or blank configuration: %j",
    async (settings) => {
      findUnique.mockResolvedValue(settings);

      expect(await getPublicSiteSettings()).toEqual({
        dateTime: DEFAULT_SITE_DATE_TIME,
        siteName: "NextPress",
        siteDescription: "A publication powered by NextPress.",
        postListingMode: "PAGINATION",
        postsPerPage: 10,
        appearance: DEFAULT_APPEARANCE,
        announcement: null,
        discovery: {
          searchEngineIndexing: true,
          rssFeed: true,
          rssFooterLink: false,
        },
      });
    },
  );

  it("preserves a configured name when the optional description is absent", async () => {
    findUnique.mockResolvedValue({
      siteName: "Example Publication",
      siteDescription: null,
      postListingMode: "UNSUPPORTED",
      postsPerPage: 500,
    });

    expect(await getPublicSiteSettings()).toEqual({
      dateTime: DEFAULT_SITE_DATE_TIME,
      siteName: "Example Publication",
      siteDescription: "A publication powered by NextPress.",
      postListingMode: "PAGINATION",
      postsPerPage: 10,
      appearance: DEFAULT_APPEARANCE,
      announcement: null,
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
    });
  });

  it("defaults only the new listing fields for a settings row predating the migration", async () => {
    findUnique.mockResolvedValue({
      siteName: "Legacy publication",
      siteDescription: null,
    });

    expect(await getPublicSiteSettings()).toEqual({
      dateTime: DEFAULT_SITE_DATE_TIME,
      siteName: "Legacy publication",
      siteDescription: "A publication powered by NextPress.",
      postListingMode: "PAGINATION",
      postsPerPage: 10,
      appearance: DEFAULT_APPEARANCE,
      announcement: null,
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
    });
  });

  it("propagates database failures instead of treating them as missing configuration", async () => {
    const failure = new Error("Database unavailable");
    findUnique.mockRejectedValue(failure);

    await expect(getPublicSiteSettings()).rejects.toBe(failure);
  });
});

it.each([
  [
    {
      websiteTemplate: "retired",
      templateSettings: "obsolete",
      colorMode: "dark",
    },
    { ...DEFAULT_APPEARANCE, colorMode: "dark" },
  ],
  [
    {
      websiteTemplate: "blog",
      templateSettings: { minimal: { accent: "red" } },
      colorMode: "obsolete",
    },
    DEFAULT_APPEARANCE,
  ],
])(
  "normalizes persisted obsolete identifiers without exposing other fields",
  async (stored, appearance) => {
    findUnique.mockResolvedValue({
      siteName: "Saved",
      ...stored,
      clientSecret: "secret",
    });
    const settings = await getPublicSiteSettings();
    expect(settings.appearance).toEqual(appearance);
    expect(settings).not.toHaveProperty("clientSecret");
  },
);
