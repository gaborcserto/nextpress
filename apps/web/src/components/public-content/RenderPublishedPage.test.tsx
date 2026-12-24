import { describe, expect, it, vi } from "vitest";

const { redirect, notFound, getPublishedPage, getPublicSiteSettings } =
  vi.hoisted(() => ({
    redirect: vi.fn((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    }),
    notFound: vi.fn(() => {
      throw new Error("NOT_FOUND");
    }),
    getPublishedPage: vi.fn(),
    getPublicSiteSettings: vi.fn(),
  }));

vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "hu" }));
vi.mock("@/lib/content/public-content.server", () => ({
  getPagePosts: vi.fn(),
  getPublishedPage,
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings,
}));
vi.mock("@/components/public-content/PublishedPage", () => ({
  PublishedPage: () => null,
}));

import { RenderPublishedPage } from "./RenderPublishedPage";

const standardPage = {
  slug: "about",
  title: "About",
  canonicalPath: "/about",
  pageType: "standard",
  content: { version: 1, blocks: [] },
};

describe("RenderPublishedPage", () => {
  it("sends a page selected as the Homepage base to the localized Homepage with a temporary redirect", async () => {
    getPublishedPage.mockResolvedValue({ ...standardPage, redirectTo: "/" });
    getPublicSiteSettings.mockResolvedValue({ postsPerPage: 10 });

    await expect(RenderPublishedPage("about")).rejects.toThrow("REDIRECT:/hu/");
    expect(redirect).toHaveBeenCalledWith("/hu/");
  });

  it("renders an ordinary page at its own URL without redirecting", async () => {
    getPublishedPage.mockResolvedValue(standardPage);
    getPublicSiteSettings.mockResolvedValue({ postsPerPage: 10 });
    redirect.mockClear();

    await RenderPublishedPage("about");

    expect(redirect).not.toHaveBeenCalled();
  });

  it("answers not found for an unpublished or unknown page", async () => {
    getPublishedPage.mockResolvedValue(null);

    await expect(RenderPublishedPage("missing")).rejects.toThrow("NOT_FOUND");
  });
});
