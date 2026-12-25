vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getPagePosts,
  getPublishedPage,
  getPublicSiteSettings,
  getNextPostBatch,
  redirect,
} = vi.hoisted(() => ({
  getPagePosts: vi.fn(),
  getPublishedPage: vi.fn(),
  getPublicSiteSettings: vi.fn(),
  getNextPostBatch: vi.fn(),
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
}));

vi.mock("@/lib/content/public-content.server", () => ({
  getPagePosts,
  getPublishedPage,
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings,
}));
vi.mock("@/components/public-shell/PublicWebsiteShell", () => ({
  PublicWebsiteShell: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/app/posts/actions", () => ({ getNextPostBatch }));
vi.mock("next/navigation", () => ({ redirect }));

import PostsPage, { generateMetadata } from "./page";

import type { ReactNode } from "react";

const post = {
  slug: "first-story",
  title: "A first story",
  summary: "A useful introduction.",
  publishedAt: "2025-02-03T00:00:00.000Z",
  author: null,
  taxonomies: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  getPublishedPage.mockResolvedValue(null);
  getPagePosts.mockResolvedValue({ posts: [post], hasMore: false });
  getPublicSiteSettings.mockResolvedValue({
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    postListingMode: "PAGINATION",
    postsPerPage: 10,
  });
});

describe("Posts archive", () => {
  it("renders the built-in archive, ignoring any Posts page that uses the slug posts", async () => {
    getPublishedPage.mockResolvedValue({
      slug: "posts",
      pageType: "posts",
      postsFilter: { type: "TAG" as const, slug: "next-js" },
    });
    getPagePosts.mockResolvedValue({ posts: [post], hasMore: true });

    render(await PostsPage({ searchParams: Promise.resolve({ page: "2" }) }));

    expect(getPagePosts).toHaveBeenCalledWith({}, 10, 10);
    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
  });

  it("renders the first page and a next link when more posts exist", async () => {
    getPagePosts.mockResolvedValue({ posts: [post], hasMore: true });

    render(await PostsPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("heading", { level: 1, name: "Posts" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A first story" })).toHaveAttribute(
      "href",
      "/en/posts/first-story",
    );
    expect(
      screen.getByRole("navigation", { name: "Post archive pages" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1")).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      "/en/posts?page=2",
    );
    expect(
      screen.queryByRole("link", { name: "Previous page" }),
    ).not.toBeInTheDocument();
    expect(getPagePosts).toHaveBeenCalledWith({}, 10, 0);
  });

  it("renders both navigation links for a middle page", async () => {
    getPagePosts.mockResolvedValue({ posts: [post], hasMore: true });

    render(await PostsPage({ searchParams: Promise.resolve({ page: "2" }) }));

    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      "/en/posts?page=3",
    );
    expect(screen.getByText("2")).toHaveAttribute("aria-current", "page");
    expect(getPagePosts).toHaveBeenCalledWith({}, 10, 10);
  });

  it("omits next navigation on the final page", async () => {
    render(await PostsPage({ searchParams: Promise.resolve({ page: "3" }) }));

    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute(
      "href",
      "/en/posts?page=2",
    );
    expect(
      screen.queryByRole("link", { name: "Next page" }),
    ).not.toBeInTheDocument();
  });

  it("uses configured batch size for URL-addressable pagination", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      postListingMode: "PAGINATION",
      postsPerPage: 3,
    });

    render(await PostsPage({ searchParams: Promise.resolve({ page: "3" }) }));

    expect(getPagePosts).toHaveBeenCalledWith({}, 3, 6);
  });

  it("selects the Load more enhancement when configured", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      postListingMode: "LOAD_MORE",
      postsPerPage: 2,
    });
    getPagePosts.mockResolvedValue({ posts: [post], hasMore: true });

    render(await PostsPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("button", { name: "Load more posts" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "A first story" })).toHaveLength(
      1,
    );
    expect(getPagePosts).toHaveBeenCalledWith({}, 2, 0);
  });

  it("renders the initial post once with pagination controls", async () => {
    getPagePosts.mockResolvedValue({ posts: [post], hasMore: true });

    render(await PostsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getAllByRole("link", { name: "A first story" })).toHaveLength(
      1,
    );
    expect(
      screen.getByRole("navigation", { name: "Post archive pages" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      "/en/posts?page=2",
    );
  });

  it("replaces Load more state when server navigation changes the archive page", async () => {
    getPublicSiteSettings.mockResolvedValue({
      discovery: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      postListingMode: "LOAD_MORE",
      postsPerPage: 2,
    });
    const pageOne = { ...post, slug: "page-one", title: "Page one story" };
    const pageTwo = { ...post, slug: "page-two", title: "Page two story" };
    getPagePosts.mockResolvedValueOnce({
      posts: [pageTwo],
      hasMore: false,
    });

    const { rerender } = render(
      await PostsPage({ searchParams: Promise.resolve({ page: "2" }) }),
    );
    expect(
      screen.getByRole("link", { name: "Page two story" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Load more posts" }),
    ).not.toBeInTheDocument();

    getPagePosts.mockResolvedValueOnce({
      posts: [pageOne],
      hasMore: true,
    });
    rerender(await PostsPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("link", { name: "Page one story" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Page two story" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("1")).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("button", { name: "Load more posts" }),
    ).toBeInTheDocument();
  });

  it("shows the intentional empty state for an empty archive", async () => {
    getPagePosts.mockResolvedValue({ posts: [], hasMore: false });

    render(await PostsPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByText("There are no published posts yet."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Post archive pages" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Previous page" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Next page" }),
    ).not.toBeInTheDocument();
  });

  it("normalizes invalid pages and returns to the archive root for an out-of-range page", async () => {
    render(
      await PostsPage({ searchParams: Promise.resolve({ page: "nope" }) }),
    );
    expect(getPagePosts).toHaveBeenCalledWith({}, 10, 0);

    getPagePosts.mockResolvedValue({ posts: [], hasMore: false });
    await expect(
      PostsPage({ searchParams: Promise.resolve({ page: "9" }) }),
    ).rejects.toThrow("redirect:/en/posts");
    expect(redirect).toHaveBeenCalledWith("/en/posts");
  });

  it.each(["0", "-1", "999999999999999999999"])(
    "normalizes unsafe page value %s to the first page",
    async (page) => {
      await PostsPage({ searchParams: Promise.resolve({ page }) });
      expect(getPagePosts).toHaveBeenCalledWith({}, 10, 0);
    },
  );
});

it("uses a locale-prefixed pagination canonical without unrelated query parameters", async () => {
  const metadata = await generateMetadata({
    searchParams: Promise.resolve({ page: "2" }),
  });
  expect(metadata.alternates?.canonical?.toString()).toBe(
    "http://localhost:49100/en/posts?page=2",
  );
});
