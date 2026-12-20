import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { MinimalHome } from "./MinimalHome";

const post = (slug: string) => ({
  slug,
  title: `Story ${slug}`,
  summary: `Summary ${slug}`,
  publishedAt: "2025-01-01T00:00:00Z",
  author: null,
  cover: null,
  taxonomies: [],
});
const posts = ["a", "b", "c", "d", "e"].map(post);
const settings = DEFAULT_APPEARANCE.templateSettings.minimal;

it("shows the carousel and sidebar only when the template settings enable them", () => {
  const { unmount } = render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription="Stories from the field."
      posts={posts}
      settings={{ ...settings, showCarousel: true, showSidebar: true }}
    />,
  );

  expect(
    screen.getByRole("region", { name: "Top stories" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("complementary")).toBeInTheDocument();
  unmount();

  render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription="Stories from the field."
      posts={posts}
      settings={{ ...settings, showCarousel: false, showSidebar: false }}
    />,
  );

  expect(screen.queryByRole("region", { name: "Top stories" })).toBeNull();
  expect(screen.queryByRole("complementary")).toBeNull();
});

it("never repeats a story across the carousel, featured and latest sections", () => {
  render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription=""
      posts={posts}
      settings={{ ...settings, showCarousel: true, showSidebar: false }}
    />,
  );

  const headings = screen
    .getAllByRole("heading")
    .map((heading) => heading.textContent)
    .filter((text) => text?.startsWith("Story "));

  expect(new Set(headings).size).toBe(headings.length);
  // Slides a–c open the carousel, d is featured and e is the latest list entry.
  expect(
    screen.getByRole("heading", { level: 2, name: "Story d" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 3, name: "Story e" }),
  ).toBeInTheDocument();
});
