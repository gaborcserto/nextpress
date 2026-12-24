import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { searchCarouselContent } from "../homepage-search";
import {
  useHomepageSources,
  type HomepageReferences,
} from "../useHomepageSources";
import { HomepageCompositionFields } from "./HomepageCompositionFields";

import type { ComponentProps } from "react";

import type { WebsiteTemplateState } from "../useWebsiteTemplate";

vi.mock("@/features/media/MediaThumbnail", () => ({
  MediaThumbnail: () => null,
}));

vi.mock("../homepage-search", () => ({
  searchPublishedStories: vi.fn(async () => [
    {
      id: "post-alpha",
      label: "Alpha story",
      detail: "Ada",
      cover: null,
      available: true,
    },
  ]),
  searchCategories: vi.fn(async () => []),
  searchCarouselContent: vi.fn(async () => []),
}));

const references: HomepageReferences = {
  posts: [],
  categories: [],
  basePage: null,
};

/** Builds the picker sources the Homepage editor shares between its section cards. */
function Composition({
  references: source,
  ...props
}: Omit<ComponentProps<typeof HomepageCompositionFields>, "sources"> & {
  references: HomepageReferences;
}) {
  const sources = useHomepageSources(source);

  return <HomepageCompositionFields sources={sources} {...props} />;
}

const magazineSite: WebsiteTemplateState = {
  status: "ready",
  template: "magazine",
};
const minimalSite: WebsiteTemplateState = {
  status: "ready",
  template: "minimal",
};

/** The disclosure of a section row: its title heading sits inside the row's summary. */
function settingsSummary(section: string) {
  const summary = screen
    .getByRole("heading", { name: section, level: 3 })
    .closest("summary");

  if (!summary) {
    throw new Error(`The ${section} row has no disclosure`);
  }

  return summary;
}

/** Expands a section row, so its settings are part of the accessibility tree as they are for users. */
function openSettings(section: string) {
  fireEvent.click(settingsSummary(section));
}

/** The section's visibility button: "Show … on the homepage" when hidden, "Hide … from the homepage" when shown. */
function visibilityName(section: string) {
  return new RegExp(`^(Show|Hide) ${section} (on|from) the homepage$`);
}

function visibilityButton(section: string) {
  return screen.getByRole("button", { name: visibilityName(section) });
}

describe("HomepageCompositionFields", () => {
  it("shows the real title of a story picked from search before the page is saved", async () => {
    const featuredManual = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: { ...DEFAULT_HOMEPAGE_SETTINGS.carousel, enabled: false },
      categories: { ...DEFAULT_HOMEPAGE_SETTINGS.categories, enabled: false },
      ticker: { ...DEFAULT_HOMEPAGE_SETTINGS.ticker, enabled: false },
      featured: {
        ...DEFAULT_HOMEPAGE_SETTINGS.featured,
        enabled: true,
        mode: "manual" as const,
        postIds: [],
      },
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <Composition
        value={featuredManual}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    openSettings("Featured stories");

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search published stories" }),
      { target: { value: "Alp" } },
    );
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Alpha story" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add selected (1)" }));

    expect(onChange).toHaveBeenLastCalledWith({
      ...featuredManual,
      featured: { ...featuredManual.featured, postIds: ["post-alpha"] },
    });

    rerender(
      <Composition
        value={{
          ...featuredManual,
          featured: { ...featuredManual.featured, postIds: ["post-alpha"] },
        }}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    const selected = screen.getByRole("list", {
      name: "Featured stories list",
    });
    expect(within(selected).getByText(/Alpha story/)).toBeInTheDocument();
    expect(
      within(selected).queryByText("Unavailable story"),
    ).not.toBeInTheDocument();
  });

  it("adds a standard page to the carousel beside posts and keeps its title and content type", async () => {
    vi.mocked(searchCarouselContent).mockResolvedValue([
      {
        id: "post-alpha",
        label: "Alpha story",
        contentType: "POST",
        detail: "Ada",
        cover: null,
        available: true,
      },
      {
        id: "page-about",
        label: "About the field",
        contentType: "STANDARD",
        cover: null,
        available: true,
      },
    ]);
    const carouselManual = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        mode: "manual" as const,
        visibleOn: { minimal: true, magazine: true },
        contentIds: [],
      },
      featured: { ...DEFAULT_HOMEPAGE_SETTINGS.featured, enabled: false },
      categories: { ...DEFAULT_HOMEPAGE_SETTINGS.categories, enabled: false },
      ticker: { ...DEFAULT_HOMEPAGE_SETTINGS.ticker, enabled: false },
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <Composition
        value={carouselManual}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    openSettings("Featured carousel");

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search posts and pages" }),
      { target: { value: "a" } },
    );
    expect(await screen.findByText("Standard page")).toBeInTheDocument();

    // The Pages filter hides posts from the results.
    fireEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(
      screen.queryByRole("checkbox", { name: "Alpha story" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All" }));

    fireEvent.click(
      await screen.findByRole("checkbox", { name: "About the field" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add selected (1)" }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...carouselManual,
      carousel: { ...carouselManual.carousel, contentIds: ["page-about"] },
    });

    rerender(
      <Composition
        value={{
          ...carouselManual,
          carousel: { ...carouselManual.carousel, contentIds: ["page-about"] },
        }}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    const selected = screen.getByRole("list", {
      name: "Carousel stories",
    });
    expect(within(selected).getByText(/About the field/)).toBeInTheDocument();
    expect(
      within(selected).queryByText("Unavailable story"),
    ).not.toBeInTheDocument();
  });

  it("hides Magazine-only sections on Minimal and shows them again on Magazine with their settings", () => {
    const configured = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      featured: {
        ...DEFAULT_HOMEPAGE_SETTINGS.featured,
        enabled: true,
        layout: "briefs" as const,
      },
      categories: { enabled: true, categoryIds: [] },
      ticker: { enabled: true, postIds: [] },
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <Composition
        value={configured}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Featured stories", level: 3 }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Category sections", level: 3 }),
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Headlines ticker", level: 3 }),
    ).toBeNull();
    expect(screen.queryByText(/Not shown in/)).toBeNull();
    openSettings("Featured stories");
    expect(
      screen.queryByRole("combobox", { name: "Featured layout" }),
    ).toBeNull();
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <Composition
        value={configured}
        references={references}
        website={magazineSite}
        onChangeAction={onChange}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Category sections", level: 3 }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Headlines ticker", level: 3 }),
    ).toBeVisible();
    expect(
      screen.getByRole("combobox", { name: "Featured layout" }),
    ).toHaveValue("briefs");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reorders only the sections the template shows, and leaves hidden sections where they were", () => {
    const onChange = vi.fn();
    render(
      <Composition
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          order: ["categories", "carousel", "ticker", "featured"],
        }}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    fireEvent.keyDown(
      screen.getByRole("button", { name: "Drag Featured stories to reorder" }),
      { key: "ArrowUp" },
    );

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        order: ["categories", "featured", "ticker", "carousel"],
      }),
    );
  });

  it("shows only the sections every template renders while the public template is unknown", () => {
    render(
      <Composition
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          categories: { enabled: true, categoryIds: [] },
        }}
        references={references}
        website={{ status: "loading" }}
        onChangeAction={vi.fn()}
      />,
    );

    expect(visibilityButton("Featured carousel")).toBeDisabled();
    expect(
      screen.queryByRole("button", {
        name: visibilityName("Category sections"),
      }),
    ).toBeNull();
    openSettings("Featured stories");
    expect(
      screen.queryByRole("combobox", { name: "Featured layout" }),
    ).toBeNull();
  });

  it("switches a section on from its card header without opening its settings", () => {
    const onChange = vi.fn();

    render(
      <Composition
        value={DEFAULT_HOMEPAGE_SETTINGS}
        references={references}
        website={magazineSite}
        onChangeAction={onChange}
      />,
    );

    fireEvent.click(visibilityButton("Featured stories"));

    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_HOMEPAGE_SETTINGS,
      featured: { ...DEFAULT_HOMEPAGE_SETTINGS.featured, enabled: true },
    });
  });

  it("turns the carousel section off when its only visible template switches it off, and keeps the other template's choice", () => {
    const onChange = vi.fn();
    const carouselOnMinimal = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        visibleOn: { minimal: true, magazine: false },
      },
    };

    render(
      <Composition
        value={carouselOnMinimal}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    fireEvent.click(visibilityButton("Featured carousel"));

    expect(onChange).toHaveBeenLastCalledWith({
      ...carouselOnMinimal,
      carousel: {
        ...carouselOnMinimal.carousel,
        enabled: false,
        visibleOn: { minimal: false, magazine: false },
      },
    });
  });

  it("turning the carousel on for Minimal does not show it on Magazine while the section was off", () => {
    const onChange = vi.fn();

    render(
      <Composition
        value={DEFAULT_HOMEPAGE_SETTINGS}
        references={references}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    fireEvent.click(visibilityButton("Featured carousel"));

    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        visibleOn: { minimal: true, magazine: false },
      },
    });
  });

  it("keeps a collapsed section's settings in the form", () => {
    render(
      <Composition
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          featured: {
            ...DEFAULT_HOMEPAGE_SETTINGS.featured,
            enabled: true,
            layout: "briefs" as const,
          },
        }}
        references={references}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    openSettings("Featured stories");
    expect(
      screen.getByRole("combobox", { name: "Featured layout" }),
    ).toHaveValue("briefs");

    fireEvent.click(settingsSummary("Featured stories"));

    expect(
      screen.getByRole("combobox", { name: "Featured layout", hidden: true }),
    ).toHaveValue("briefs");
    expect(
      settingsSummary("Featured stories").parentElement,
    ).not.toHaveAttribute("open");
  });
});
