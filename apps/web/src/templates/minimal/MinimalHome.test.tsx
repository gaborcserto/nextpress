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
const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map(post);
const homepage = {
  carousel: [a!, b!, c!].map((slide) => ({ kind: "POST" as const, ...slide })),
  featured: [d!],
  latest: [e!],
  categories: [],
  ticker: [],
  announcement: null,
  featuredLayout: "lead" as const,
};
const categoryBatch = {
  categories: [
    { type: "CATEGORY" as const, slug: "field", name: "Field", postCount: 4 },
  ],
  hasMore: false,
  total: 1,
};
const settings = DEFAULT_APPEARANCE.templateSettings.minimal;

it("shows the carousel and sidebar only when the Home page and the template enable them", () => {
  const { unmount } = render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription="Stories from the field."
      homepage={homepage}
      categoryBatch={categoryBatch}
      settings={{ ...settings, showSidebar: true }}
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
      homepage={{ ...homepage, carousel: [] }}
      settings={{ ...settings, showSidebar: false }}
    />,
  );

  expect(screen.queryByRole("region", { name: "Top stories" })).toBeNull();
  expect(screen.queryByRole("complementary")).toBeNull();
});

it("renders the server-selected sections without repeating a story", () => {
  render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription=""
      homepage={homepage}
      settings={{ ...settings, showSidebar: false }}
    />,
  );

  const headings = screen
    .getAllByRole("heading")
    .map((heading) => heading.textContent)
    .filter((text) => text?.startsWith("Story "));

  expect(new Set(headings).size).toBe(headings.length);
  expect(
    screen.getByRole("heading", { level: 2, name: "Story d" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 3, name: "Story e" }),
  ).toBeInTheDocument();
});

it("shows category story counts from the public directory", () => {
  render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription=""
      homepage={homepage}
      categoryBatch={categoryBatch}
      settings={{ ...settings, showSidebar: true }}
    />,
  );

  expect(screen.getByRole("link", { name: "Field 4 stories" })).toHaveAttribute(
    "href",
    expect.stringContaining("/field"),
  );
});

it("renders no homepage section containers when nothing is published", () => {
  const { container } = render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{
        carousel: [],
        featured: [],
        latest: [],
        categories: [],
        ticker: [],
        announcement: null,
        featuredLayout: "lead" as const,
      }}
      settings={{ ...settings, showSidebar: false }}
    />,
  );

  expect(
    container.querySelector("section[aria-labelledby='featured-title']"),
  ).toBeNull();
  expect(
    container.querySelector("section[aria-labelledby='latest-title']"),
  ).toBeNull();
  expect(screen.queryByRole("region", { name: "Top stories" })).toBeNull();
});

it("renders a standard or gallery page slide with its title and link only", () => {
  render(
    <MinimalHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{
        ...homepage,
        carousel: [
          {
            kind: "PAGE" as const,
            slug: "about-the-field",
            title: "About the field",
            layout: "STANDARD" as const,
            cover: null,
          },
        ],
      }}
      settings={{ ...settings }}
    />,
  );

  const link = screen.getByRole("link", { name: "About the field" });

  expect(link.getAttribute("href")).toContain("/pages/about-the-field");
  // Pages have no summary, byline or reading time, so the slide renders no paragraphs.
  expect(link.closest("article")?.querySelectorAll("p")).toHaveLength(0);
});

it("shows the configured site description in the introduction and the About widget", () => {
  const { container } = render(
    <MinimalHome
      siteName="Demo"
      siteDescription="Field notes on the public web."
      homepage={homepage}
      categoryBatch={categoryBatch}
      settings={{ ...settings, showSidebar: true }}
    />,
  );

  expect(container.querySelector("#about-title")).not.toBeNull();
  expect(screen.getAllByText("Field notes on the public web.")).toHaveLength(2);
  expect(screen.queryByText("Demo", { selector: "p" })).toBeNull();
});

it.each(["", "   "])(
  "omits the introduction description and the About widget for %j",
  (siteDescription) => {
    const { container } = render(
      <MinimalHome
        siteName="Demo"
        siteDescription={siteDescription}
        homepage={homepage}
        categoryBatch={categoryBatch}
        settings={{ ...settings, showSidebar: true }}
      />,
    );

    expect(container.querySelector("#about-title")).toBeNull();
    expect(container.querySelector("[class*=lead]")).toBeNull();
    expect(screen.queryByText("Demo", { selector: "p" })).toBeNull();
  },
);

it("names the latest section 'Latest posts'", () => {
  render(
    <MinimalHome
      siteName="Demo"
      siteDescription=""
      homepage={homepage}
      categoryBatch={categoryBatch}
      settings={settings}
    />,
  );

  expect(
    screen.getByRole("heading", { name: "Latest posts" }),
  ).toBeInTheDocument();
});
