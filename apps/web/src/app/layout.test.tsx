vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () =>
      request.savedMode === undefined
        ? undefined
        : { value: request.savedMode },
  }),
  headers: async () => new Headers(),
}));
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublicSiteSettingsForLayout, request } = vi.hoisted(() => ({
  request: { savedMode: undefined as string | undefined },
  getPublicSiteSettingsForLayout: vi.fn(),
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettingsForLayout,
}));
vi.mock("next/font/google", () => ({
  Archivo: () => ({ variable: "font-archivo" }),
  Bricolage_Grotesque: () => ({ variable: "font-bricolage" }),
  Inter: () => ({ variable: "font-inter" }),
  Newsreader: () => ({ variable: "font-newsreader" }),
  Source_Serif_4: () => ({ variable: "font-source-serif" }),
}));

import RootLayout, { generateMetadata } from "./layout";

beforeEach(() => {
  vi.resetAllMocks();
  request.savedMode = undefined;
  getPublicSiteSettingsForLayout.mockResolvedValue({
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    siteName: "Example Publication",
    siteDescription: "Independent reporting.",
  });
});

describe("public layout settings integration", () => {
  it("server-renders System when no valid site or visitor default exists", async () => {
    const markup = renderToStaticMarkup(
      await RootLayout({ children: <p>Page content</p> }),
    );
    const html = new DOMParser().parseFromString(
      markup,
      "text/html",
    ).documentElement;
    expect(html.getAttribute("data-website-template")).toBe("minimal");
    expect(html.getAttribute("data-scroll-behavior")).toBe("smooth");
    expect(html.getAttribute("data-color-mode")).toBe("system");
    expect(html.hasAttribute("data-theme")).toBe(false);
  });

  it("leaves route content outside the regular site shell", async () => {
    render(await RootLayout({ children: <p>Page content</p> }), {
      container: document,
    });

    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("uses the same public identity for the existing title and description metadata", async () => {
    expect(await generateMetadata()).toEqual({
      title: "Example Publication",
      description: "Independent reporting.",
      metadataBase: new URL("http://localhost:49100"),
      robots: { index: true, follow: true },
      openGraph: { siteName: "Example Publication", type: "website" },
    });
  });

  it("propagates settings failures to the root error boundary", async () => {
    getPublicSiteSettingsForLayout.mockRejectedValue(
      new Error("private settings failure"),
    );
    await expect(RootLayout({ children: <p>Page content</p> })).rejects.toThrow(
      "private settings failure",
    );
  });
});

it.each(["light", "dark", "system"])(
  "SSR applies saved %s with validated template/preset selectors",
  async (colorMode) => {
    getPublicSiteSettingsForLayout.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      siteName: "Saved",
      appearance: {
        websiteTemplate: "magazine",
        colorMode,
      },
    });
    const markup = renderToStaticMarkup(
      await RootLayout({ children: <p>Content</p> }),
    );
    expect(markup).toContain(`data-color-mode="${colorMode}"`);
    expect(markup).toContain('data-website-template="magazine"');
  },
);

it.each(["light", "dark", "system"])(
  "SSR visitor %s overrides an explicit site default",
  async (mode) => {
    request.savedMode = mode;
    getPublicSiteSettingsForLayout.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      siteName: "Saved",
      appearance: {
        websiteTemplate: "magazine",
        colorMode: "dark",
      },
    });
    expect(
      renderToStaticMarkup(await RootLayout({ children: <p>Content</p> })),
    ).toContain(`data-color-mode="${mode}"`);
  },
);

it("rejects invalid visitor preferences and falls back to the saved site mode", async () => {
  request.savedMode = "invalid";
  getPublicSiteSettingsForLayout.mockResolvedValue({
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    siteName: "Saved",
    appearance: {
      websiteTemplate: "magazine",
      colorMode: "dark",
    },
  });
  expect(
    renderToStaticMarkup(await RootLayout({ children: <p>Content</p> })),
  ).toContain('data-color-mode="dark"');
});

it("uses System for an invalid site color mode without mutating site settings", async () => {
  getPublicSiteSettingsForLayout.mockResolvedValue({
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    siteName: "Saved",
    appearance: {
      websiteTemplate: "magazine",
      colorMode: "obsolete",
    },
  });
  expect(
    renderToStaticMarkup(await RootLayout({ children: <p>Content</p> })),
  ).toContain('data-color-mode="system"');
});

describe("public discovery metadata", () => {
  it("allows indexing when the effective discovery state permits it", async () => {
    getPublicSiteSettingsForLayout.mockResolvedValueOnce({
      siteName: "Example Publication",
      siteDescription: "Independent reporting.",
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
    });

    expect(await generateMetadata()).toMatchObject({
      robots: { index: true, follow: true },
    });
  });

  it("marks every page noindex when the effective discovery state forbids indexing", async () => {
    getPublicSiteSettingsForLayout.mockResolvedValueOnce({
      siteName: "Example Publication",
      siteDescription: "Independent reporting.",
      discovery: {
        searchEngineIndexing: false,
        rssFeed: true,
        rssFooterLink: false,
      },
    });

    expect(await generateMetadata()).toMatchObject({
      robots: { index: false, follow: true },
    });
  });
});
