import { afterEach, expect, it, vi } from "vitest";

import {
  getPublicSiteSettings,
  getPublicSiteSettingsForLayout,
} from "./public-site-settings.server";

const { requestHeaders } = vi.hoisted(() => ({
  requestHeaders: vi.fn(async () => new Headers()),
}));
vi.mock("next/headers", () => ({ headers: requestHeaders }));

afterEach(() => {
  vi.unstubAllGlobals();
  requestHeaders.mockReset();
  requestHeaders.mockResolvedValue(new Headers());
});

it("shows no description, in any locale, when the API is unavailable", async () => {
  requestHeaders.mockResolvedValue(new Headers({ "x-nextpress-locale": "hu" }));
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(null, {
        status: 500,
        headers: { "x-nextpress-service-unavailable": "1" },
      }),
    ),
  );

  expect((await getPublicSiteSettingsForLayout()).siteDescription).toBe("");
});
it("consumes validated public settings with API-owned defaults", async () => {
  const settings = {
    siteName: "NextPress",
    siteDescription: "A publication powered by NextPress.",
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    postListingMode: "PAGINATION",
    postsPerPage: 10,
  };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(settings)));
  expect(await getPublicSiteSettings()).toEqual(settings);
});
it("does not replace API outages with default settings", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
  );
  await expect(getPublicSiteSettings()).rejects.toMatchObject({ status: 500 });
});

it("uses local layout defaults only when the API is unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(null, {
        status: 500,
        headers: { "x-nextpress-service-unavailable": "1" },
      }),
    ),
  );

  await expect(getPublicSiteSettingsForLayout()).resolves.toEqual({
    siteName: "NextPress",
    siteDescription: "",
    postListingMode: "PAGINATION",
    postsPerPage: 10,
    announcement: null,
    // The fail-closed fallback: indexing is off and no feed link is shown while settings are unknown.
    discovery: {
      searchEngineIndexing: false,
      rssFeed: false,
      rssFooterLink: false,
    },
  });
});

it("preserves obsolete identifiers for safe canonical resolution", async () => {
  const settings = {
    siteName: "Saved",
    siteDescription: "",
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    postListingMode: "PAGINATION",
    postsPerPage: 10,
    appearance: {
      websiteTemplate: "retired",
      templateSettings: "obsolete",
      colorMode: "dark",
    },
  };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(settings)));
  expect(await getPublicSiteSettings()).toEqual(settings);
});
it("rejects malformed appearance instead of returning successful defaults", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        siteName: "Saved",
        siteDescription: "",
        discovery: {
          searchEngineIndexing: true,
          rssFeed: true,
          rssFooterLink: false,
        },
        postListingMode: "PAGINATION",
        postsPerPage: 10,
        appearance: { websiteTemplate: 5 },
      }),
    ),
  );
  await expect(getPublicSiteSettings()).rejects.toMatchObject({
    code: "contract",
  });
});
