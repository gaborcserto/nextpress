import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { MagazineHome } from "./MagazineHome";

import type { PublicHomepage } from "@/lib/content/public-content.server";

const defaultSectionOrder: PublicHomepage["order"] = [
  "carousel",
  "featured",
  "categories",
  "ticker",
];

const post = (slug: string) => ({
  slug,
  title: `Story ${slug}`,
  summary: `Summary ${slug}`,
  publishedAt: "2025-01-01T00:00:00Z",
  author: null,
  cover: null,
  taxonomies: [],
});
const [a, b, c, d, e, f] = ["a", "b", "c", "d", "e", "f"].map(post);
const homepage = {
  carousel: [a!, b!, c!].map((slide) => ({ kind: "POST" as const, ...slide })),
  featured: [d!, e!, f!],
  latest: [] as (typeof a)[],
  categories: [],
  ticker: [] as Array<{ slug: string; title: string }>,
  announcement: null,
  order: defaultSectionOrder,
  basePage: null,
  featuredLayout: "lead" as const,
};
const settings = DEFAULT_APPEARANCE.templateSettings.magazine;

it.each(["lead", "balanced", "briefs"] as const)(
  "reflects the %s featured layout on the featured grid",
  (featuredLayout) => {
    const { container } = render(
      <MagazineHome
        siteName="Field Notes"
        siteDescription=""
        homepage={{ ...homepage, featuredLayout }}
        settings={settings}
      />,
    );

    expect(
      container.querySelector("[data-layout]")?.getAttribute("data-layout"),
    ).toBe(featuredLayout);
  },
);

it("omits the carousel when the Home page does not show it for this template", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{ ...homepage, carousel: [] }}
      settings={{ ...settings }}
    />,
  );

  expect(screen.queryByRole("region", { name: "Top stories" })).toBeNull();
});

it("keeps stories unique across the carousel, featured group and latest grid", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{ ...homepage, latest: [] }}
      settings={settings}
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

it("renders headlines in a ticker only when headlines are selected", () => {
  const { unmount } = render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{ ...homepage, ticker: [{ slug: "a", title: "Story a" }] }}
      settings={{ ...settings }}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Pause headlines" }),
  ).toBeInTheDocument();
  unmount();

  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={homepage}
      settings={{ ...settings }}
    />,
  );

  expect(screen.queryByRole("button", { name: "Pause headlines" })).toBeNull();
});

it("renders category sections with a link to the archive", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{
        ...homepage,
        categories: [
          {
            taxonomy: { type: "CATEGORY", slug: "field", name: "Field" },
            posts: [d!],
          },
        ],
      }}
      settings={{ ...settings }}
    />,
  );

  expect(
    screen.getByRole("heading", { level: 2, name: "Field" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /View all Field/ })).toHaveAttribute(
    "href",
    expect.stringContaining("/field"),
  );
});

it("renders a standard or gallery page slide with its title and link only", () => {
  render(
    <MagazineHome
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

const headline = { slug: "headline", title: "Headline" };
const latestPosts = [a!, b!];
const categoryBatch = { categories: [], hasMore: false, total: 0 };

function renderHome(overrides: Partial<typeof homepage>, sidebar = false) {
  return render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{ ...homepage, ...overrides }}
      settings={{ ...settings, showSidebar: sidebar }}
      categoryBatch={categoryBatch}
    />,
  );
}

const rule = (title: string) =>
  document.querySelector(`[aria-labelledby="${title}"]`)?.className ?? "";

it("draws no rule above the first visible section when only the featured group is shown", () => {
  renderHome({ carousel: [], ticker: [], latest: [] });

  expect(rule("featured-title")).not.toMatch(/divided/);
});

it("draws the thick rule above Featured stories when the carousel precedes it", () => {
  renderHome({ ticker: [], latest: [] });

  expect(rule("featured-title")).toMatch(/divided/);
});

it("draws the thick rule above Featured stories when the ticker precedes it", () => {
  renderHome({ carousel: [], ticker: [headline], latest: [] });

  expect(rule("featured-title")).toMatch(/divided/);
});

it("draws no rule above the latest list when nothing visible precedes it", () => {
  renderHome({ carousel: [], ticker: [], featured: [], latest: latestPosts });

  expect(rule("latest-title")).not.toMatch(/divided/);
});

it("draws no rule above the latest list even when Featured stories precede it", () => {
  renderHome({ carousel: [], ticker: [], latest: latestPosts });

  expect(rule("latest-title")).not.toMatch(/divided/);
});

it("renders no carousel, ticker or rule elements when those sections are disabled or empty", () => {
  const { container } = renderHome({
    carousel: [],
    ticker: [],
    featured: [],
    latest: [],
  });

  expect(container.querySelector("[data-carousel]")).toBeNull();
  expect(container.querySelector("[data-ticker], [class*=ticker]")).toBeNull();
  expect(container.querySelector("[class*=divided]")).toBeNull();
  // With nothing visible the empty message is the column content, so the column is not hidden.
  expect(
    container.querySelector("[data-column]")?.getAttribute("data-column"),
  ).toBe("true");
  expect(container.querySelector("p[class*=empty]")).not.toBeNull();
});

it("marks the column empty when only the carousel is shown, so a sidebar has no rule above it", () => {
  const { container } = renderHome(
    { ticker: [], featured: [], latest: [] },
    true,
  );

  expect(
    container.querySelector("[data-column]")?.getAttribute("data-column"),
  ).toBe("false");
  expect(container.querySelector("aside")).not.toBeNull();
});

it("draws the matching thick rule below Featured stories when a content section follows", () => {
  renderHome({ carousel: [], ticker: [], latest: latestPosts });

  expect(rule("featured-title")).toMatch(/followed/);
});

it("draws no rule below Featured stories when no content section follows", () => {
  renderHome({ carousel: [], ticker: [], latest: [], categories: [] });

  expect(rule("featured-title")).not.toMatch(/followed/);
});

it("omits tags from article cards on the Magazine homepage", () => {
  render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{
        ...homepage,
        latest: [
          {
            ...a!,
            taxonomies: [
              {
                type: "TAG" as const,
                slug: "architecture",
                name: "Architecture",
              },
            ],
          },
        ],
      }}
      settings={settings}
      categoryBatch={{ categories: [], hasMore: false, total: 0 }}
    />,
  );

  expect(
    screen.getAllByRole("heading", { name: "Story a" }).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByText("Architecture")).toBeNull();
  expect(screen.queryByText(/Tags/)).toBeNull();
});

it("renders the selected page body in the main column and no latest list", () => {
  const { container } = render(
    <MagazineHome
      siteName="Field Notes"
      siteDescription=""
      homepage={{
        ...homepage,
        latest: [],
        basePage: { slug: "about", title: "About" },
      }}
      settings={settings}
    >
      <p>Selected page body</p>
    </MagazineHome>,
  );

  expect(screen.getByText("Selected page body")).toBeVisible();
  expect(
    container.querySelector("section[aria-labelledby='latest-title']"),
  ).toBeNull();
});
