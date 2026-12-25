vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getPublishedPost,
  getPublishedPosts,
  getPublishedPostNeighbours,
  notFound,
} = vi.hoisted(() => ({
  getPublishedPost: vi.fn(),
  getPublishedPosts: vi.fn(),
  getPublishedPostNeighbours: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
}));

vi.mock("@/lib/content/public-content.server", () => ({
  getPublishedPost,
  getPublishedPostNeighbours,
  getPublishedPosts,
}));
vi.mock("@/lib/settings/public-site-settings.server", () => ({
  getPublicSiteSettings: vi.fn().mockResolvedValue({
    discovery: {
      searchEngineIndexing: true,
      rssFeed: true,
      rssFooterLink: false,
    },
    appearance: {
      websiteTemplate: "blog",
      colorMode: "dark",
    },
  }),
}));
vi.mock("@/components/public-shell/PublicWebsiteShell", () => ({
  PublicWebsiteShell: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  notFound,
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

import PostPage, { generateMetadata } from "./page";

import type { ReactNode } from "react";

const post = {
  slug: "first-story",
  title: "A first story",
  summary: "A useful introduction.",
  content: {
    version: 1 as const,
    blocks: [
      { type: "paragraph" as const, children: [{ text: "The article body." }] },
    ],
  },
  publishedAt: "2025-02-03T00:00:00.000Z",
  author: { name: "Ada Writer" },
  taxonomies: [{ type: "CATEGORY" as const, slug: "essays", name: "Essays" }],
  cover: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  getPublishedPost.mockResolvedValue(post);
  getPublishedPosts.mockResolvedValue({ posts: [], hasMore: false });
  getPublishedPostNeighbours.mockResolvedValue({ newer: null, older: null });
});

describe("Public post detail", () => {
  it("renders the article with publication details, safe rich content, and archive navigation", async () => {
    render(
      await PostPage({ params: Promise.resolve({ slug: "first-story" }) }),
    );

    expect(screen.getByRole("article")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "A first story" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The article body.")).toBeInTheDocument();
    expect(screen.getByText("Ada Writer")).toBeInTheDocument();
    expect(screen.getAllByText("Essays").length).toBeGreaterThan(0);
    expect(screen.getByRole("time")).toHaveAttribute(
      "dateTime",
      post.publishedAt,
    );
    expect(screen.getByRole("link", { name: "Close article" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
  });

  it("renders without optional author, category, summary, or cover data", async () => {
    getPublishedPost.mockResolvedValue({
      ...post,
      author: null,
      taxonomies: [],
      summary: "",
      cover: null,
    });
    render(
      await PostPage({ params: Promise.resolve({ slug: "first-story" }) }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "A first story" }),
    ).toBeInTheDocument();
    expect(screen.getByText("The article body.")).toBeInTheDocument();
    expect(screen.queryByText("Written by")).not.toBeInTheDocument();
  });

  it("uses the same unavailable response for missing or non-public posts", async () => {
    getPublishedPost.mockResolvedValue(null);
    await expect(
      PostPage({ params: Promise.resolve({ slug: "unavailable" }) }),
    ).rejects.toThrow("not-found");
    expect(notFound).toHaveBeenCalled();
  });

  it("generates basic title and summary metadata only for available posts", async () => {
    await expect(
      generateMetadata({ params: Promise.resolve({ slug: "first-story" }) }),
    ).resolves.toEqual({
      title: "A first story",
      description: "A useful introduction.",
      alternates: {
        canonical: new URL("http://localhost:49100/en/posts/first-story"),
        types: {
          "application/rss+xml": new URL("http://localhost:49100/rss.xml"),
        },
      },
      openGraph: {
        title: "A first story",
        description: "A useful introduction.",
        type: "website",
        url: new URL("http://localhost:49100/en/posts/first-story"),
      },
    });
    getPublishedPost.mockResolvedValue(null);
    await expect(
      generateMetadata({ params: Promise.resolve({ slug: "missing" }) }),
    ).resolves.toEqual({});
  });
});

it("requests one bounded discovery batch and propagates upstream failures", async () => {
  getPublishedPosts.mockRejectedValue(
    new Error("Public content is temporarily unavailable."),
  );
  await expect(
    PostPage({ params: Promise.resolve({ slug: post.slug }) }),
  ).rejects.toThrow("temporarily unavailable");
  expect(getPublishedPosts).toHaveBeenCalledWith({ limit: 5 });
});
