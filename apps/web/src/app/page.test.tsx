import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const defaultSectionOrder: PublicHomepage["order"] = [
  "carousel",
  "featured",
  "categories",
  "ticker",
];

const emptyHomepage = {
  order: defaultSectionOrder,
  basePage: null,
  carousel: [],
  featured: [],
  latest: [],
  categories: [],
  ticker: [],
  announcement: null,
};

const {
  getPublishedCategories,
  getPublishedHome,
  getPublishedHomepage,
  getPublishedPage,
  getPublishedTags,
  getPublicSiteSettings,
} = vi.hoisted(() => ({
  getPublishedPage: vi.fn(),
  getPublishedCategories: vi
    .fn()
    .mockResolvedValue({ categories: [], hasMore: false, total: 0 }),
  getPublishedHome: vi.fn().mockResolvedValue(null),
  getPublishedHomepage: vi.fn(),
  getPublishedTags: vi
    .fn()
    .mockResolvedValue({ tags: [], hasMore: false, total: 0 }),
  getPublicSiteSettings: vi.fn(),
}));

vi.mock("@/lib/content/public-content.server", () => ({
  getPublishedCategories,
  getPublishedHome,
  getPublishedHomepage,
  getPublishedPage,
  getPublishedTags,
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings,
}));
vi.mock(
  "@/components/public-shell/PublicWebsiteShell/public-navigation.server",
  () => ({
    getNavigationForShell: async () => ({
      header: [],
      footer: [],
      sidebar: [],
    }),
  }),
);
vi.mock("@/components/public-shell/PublicWebsiteShell", () => ({
  PublicWebsiteShell: ({ children }: { children: ReactNode }) => children,
}));

import Home from "./page";

import type { ReactNode } from "react";

import type { PublicHomepage } from "@/lib/content/public-content.server";

describe("Home", () => {
  it("renders the selected base page body under the sections, without its title", async () => {
    getPublicSiteSettings.mockResolvedValueOnce({ siteName: "Field Notes" });
    getPublishedHomepage.mockResolvedValueOnce({
      ...emptyHomepage,
      basePage: { slug: "about", title: "About" },
    });
    getPublishedPage.mockResolvedValueOnce({
      slug: "about",
      title: "About us",
      content: {
        version: 1,
        blocks: [{ type: "paragraph", children: [{ text: "About body" }] }],
      },
    });

    render(await Home());

    expect(getPublishedPage).toHaveBeenCalledWith("about");
    expect(screen.getByText("About body")).toBeVisible();
    expect(screen.queryByText("About us")).not.toBeInTheDocument();
  });

  it("renders no Homepage body of its own when the base is the latest stories", async () => {
    getPublishedPage.mockClear();
    getPublicSiteSettings.mockResolvedValueOnce({ siteName: "Field Notes" });
    getPublishedHomepage.mockResolvedValueOnce(emptyHomepage);
    getPublishedHome.mockResolvedValueOnce({
      title: "Hidden title",
      content: {
        version: 1,
        blocks: [{ type: "paragraph", children: [{ text: "Old body" }] }],
      },
    });

    const { container } = render(await Home());

    expect(screen.queryByText("Old body")).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden title")).not.toBeInTheDocument();
    expect(getPublishedPage).not.toHaveBeenCalled();
    expect(container.querySelector("[data-home] h1")?.tagName).toBe("H1");
  });

  it("renders the configured publication and latest published post summaries", async () => {
    getPublishedHome.mockResolvedValueOnce(null);
    getPublicSiteSettings.mockResolvedValue({
      siteName: "Field Notes",
      siteDescription: "Stories from the field.",
    });
    const story = {
      slug: "first-story",
      title: "A first story",
      summary: "A useful introduction.",
      publishedAt: "2025-02-03T00:00:00.000Z",
      author: { name: "A. Writer" },
      cover: null,
      taxonomies: [{ type: "CATEGORY", slug: "essays", name: "Essays" }],
    };
    getPublishedHomepage.mockResolvedValue({
      ...emptyHomepage,
      featured: [story],
      latest: [story],
    });
    getPublishedCategories.mockResolvedValue({
      categories: [
        { type: "CATEGORY", slug: "essays", name: "Essays", postCount: 1 },
      ],
      hasMore: false,
      total: 1,
    });

    render(await Home());

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Latest from the publication",
      }),
    ).toBeInTheDocument();
    // The configured description is the introduction and the About widget text.
    expect(screen.getAllByText("Stories from the field.")).toHaveLength(2);
    expect(
      screen.getByRole("heading", { name: "Featured post" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "A first story" })[0],
    ).toHaveAttribute("href", "/en/posts/first-story");
    expect(
      screen.getAllByText("A useful introduction.").length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("By A. Writer")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Essays 1 story" }),
    ).toHaveAttribute("href", "/en/categories/essays");
    expect(screen.getAllByText("February 3, 2025, 00:00")[0]).toHaveAttribute(
      "datetime",
      "2025-02-03T00:00:00.000Z",
    );
    expect(screen.getByRole("link", { name: "All posts" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
  });

  it("renders a useful empty state when there are no published posts", async () => {
    getPublishedHome.mockResolvedValueOnce(null);
    getPublicSiteSettings.mockResolvedValue({
      siteName: "Field Notes",
      siteDescription: "Stories from the field.",
    });
    getPublishedHomepage.mockResolvedValue(emptyHomepage);

    render(await Home());

    expect(
      screen.getByText("There are no published posts yet."),
    ).toBeInTheDocument();
  });
});

it("requests a bounded shared tag collection and preserves failure behavior", async () => {
  getPublishedHome.mockResolvedValueOnce(null);
  getPublishedTags.mockRejectedValueOnce(
    new Error("Public tags are temporarily unavailable."),
  );
  await expect(Home()).rejects.toThrow("temporarily unavailable");
  expect(getPublishedTags).toHaveBeenCalledWith({ limit: 12 });
});
