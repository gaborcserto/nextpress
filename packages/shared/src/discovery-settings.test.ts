import { describe, expect, it } from "vitest";

import {
  DEFAULT_DISCOVERY_SETTINGS,
  DiscoverySettingsSchema,
  effectiveDiscovery,
  publicOriginFrom,
  readDiscoverySettings,
  searchEngineIndexingPermitted,
} from "./discovery-settings";

describe("discovery settings contract", () => {
  it("defaults to indexable with a 20-post summary feed, and the footer icon off", () => {
    expect(readDiscoverySettings(undefined)).toEqual({
      searchEngineIndexing: true,
      rssEnabled: true,
      rssPostLimit: 20,
      rssContentMode: "summary",
      rssFooterIcon: false,
    });
    expect(DEFAULT_DISCOVERY_SETTINGS.rssPostLimit).toBe(20);
  });

  it("keeps valid fields and resets only the corrupt ones", () => {
    expect(
      readDiscoverySettings({
        searchEngineIndexing: false,
        rssPostLimit: 500,
        rssContentMode: "full",
      }),
    ).toEqual({
      searchEngineIndexing: false,
      rssEnabled: true,
      rssPostLimit: 20,
      rssContentMode: "full",
      rssFooterIcon: false,
    });
  });

  it("falls back to defaults for a non-object stored value", () => {
    expect(readDiscoverySettings("corrupt")).toEqual(
      DEFAULT_DISCOVERY_SETTINGS,
    );
    expect(readDiscoverySettings(null)).toEqual(DEFAULT_DISCOVERY_SETTINGS);
  });

  it.each([
    { rssPostLimit: 0 },
    { rssPostLimit: 101 },
    { rssPostLimit: 2.5 },
    { rssContentMode: "html" },
    { searchEngineIndexing: "yes" },
    { unknownField: true },
  ])("rejects an invalid write payload %j", (value) => {
    expect(
      DiscoverySettingsSchema.safeParse({
        ...DEFAULT_DISCOVERY_SETTINGS,
        ...value,
      }).success,
    ).toBe(false);
  });

  it("accepts the limits themselves", () => {
    expect(
      DiscoverySettingsSchema.safeParse({
        ...DEFAULT_DISCOVERY_SETTINGS,
        rssPostLimit: 1,
      }).success,
    ).toBe(true);
    expect(
      DiscoverySettingsSchema.safeParse({
        ...DEFAULT_DISCOVERY_SETTINGS,
        rssPostLimit: 100,
      }).success,
    ).toBe(true);
  });
});

describe("deployment indexing policy", () => {
  it("permits indexing when the variable is unset, empty or enabled", () => {
    expect(searchEngineIndexingPermitted({})).toBe(true);
    expect(
      searchEngineIndexingPermitted({ NEXTPRESS_SEARCH_INDEXING: "" }),
    ).toBe(true);
    expect(
      searchEngineIndexingPermitted({ NEXTPRESS_SEARCH_INDEXING: " enabled " }),
    ).toBe(true);
  });

  it("restricts indexing for disabled and for any unrecognised value", () => {
    expect(
      searchEngineIndexingPermitted({ NEXTPRESS_SEARCH_INDEXING: "disabled" }),
    ).toBe(false);
    expect(
      searchEngineIndexingPermitted({ NEXTPRESS_SEARCH_INDEXING: "Enabled" }),
    ).toBe(false);
    expect(
      searchEngineIndexingPermitted({ NEXTPRESS_SEARCH_INDEXING: "off" }),
    ).toBe(false);
  });
});

describe("effective discovery state", () => {
  it("lets the deployment restriction override a stored indexing preference", () => {
    expect(
      effectiveDiscovery(
        { ...DEFAULT_DISCOVERY_SETTINGS, searchEngineIndexing: true },
        false,
      ).searchEngineIndexing,
    ).toBe(false);
  });

  it("keeps the stored indexing preference when the deployment permits indexing", () => {
    expect(
      effectiveDiscovery(DEFAULT_DISCOVERY_SETTINGS, true).searchEngineIndexing,
    ).toBe(true);
    expect(
      effectiveDiscovery(
        { ...DEFAULT_DISCOVERY_SETTINGS, searchEngineIndexing: false },
        true,
      ).searchEngineIndexing,
    ).toBe(false);
  });

  it("shows the footer icon only while the feed is enabled", () => {
    expect(
      effectiveDiscovery(
        { ...DEFAULT_DISCOVERY_SETTINGS, rssFooterIcon: true },
        true,
      ).rssFooterLink,
    ).toBe(true);
    expect(
      effectiveDiscovery(
        {
          ...DEFAULT_DISCOVERY_SETTINGS,
          rssEnabled: false,
          rssFooterIcon: true,
        },
        true,
      ),
    ).toEqual({
      searchEngineIndexing: true,
      rssFeed: false,
      rssFooterLink: false,
    });
  });
});

describe("public origin", () => {
  it("returns the canonical origin of a valid SITE_URL", () => {
    expect(publicOriginFrom({ SITE_URL: "https://news.example/" })).toBe(
      "https://news.example",
    );
  });

  it.each([
    undefined,
    "",
    "not a url",
    "ftp://news.example",
    "https://news.example/path",
    "https://user:pw@news.example",
    "https://news.example?x=1",
  ])("returns null for an unusable SITE_URL %s", (value) => {
    expect(publicOriginFrom({ SITE_URL: value })).toBeNull();
  });
});
