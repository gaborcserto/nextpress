import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { MagazineHome } from "./MagazineHome";

const post = (slug: string) => ({
  slug,
  title: `Story ${slug}`,
  summary: `Summary ${slug}`,
  publishedAt: "2025-01-01T00:00:00Z",
  author: null,
  cover: null,
  taxonomies: [],
});
const posts = ["a", "b", "c", "d", "e", "f"].map(post);
const settings = DEFAULT_APPEARANCE.templateSettings.magazine;

it.each(["lead", "balanced", "briefs"] as const)(
  "reflects the %s featured layout on the featured grid",
  (featuredLayout) => {
    const { container } = render(
      <MagazineHome
        siteName="Field Notes"
        siteDescription=""
        posts={posts}
        settings={{ ...settings, featuredLayout }}
      />,
    );

    expect(
      container.querySelector("[data-layout]")?.getAttribute("data-layout"),
    ).toBe(featuredLayout);
  },
);

it("omits the carousel when the setting is off", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      posts={posts}
      settings={{ ...settings, showCarousel: false }}
    />,
  );

  expect(screen.queryByRole("region", { name: "Top stories" })).toBeNull();
});

it("keeps stories unique across the carousel, featured group and latest grid", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      posts={posts}
      settings={{ ...settings, showCarousel: true, featuredLayout: "lead" }}
    />,
  );

  const titles = screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent)
    .filter((text) => text?.startsWith("Story"));
  const storyTitles = screen
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);

  expect(new Set([...titles, ...storyTitles]).size).toBe(
    titles.length + storyTitles.length,
  );
});
