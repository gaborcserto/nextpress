import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HomepageSidebarFields } from "./HomepageSidebarFields";

import type { HomepageSources } from "../useHomepageSources";
import type { WebsiteTemplateState } from "../useWebsiteTemplate";

const sources: HomepageSources = {
  storyLabels: [],
  postLabels: [],
  categoryLabels: [],
  storySearch: vi.fn(async () => []),
  contentSearch: vi.fn(async () => []),
  categorySearch: vi.fn(async () => []),
};

const minimalSite: WebsiteTemplateState = {
  status: "ready",
  template: "minimal",
};
const magazineSite: WebsiteTemplateState = {
  status: "ready",
  template: "magazine",
};

describe("HomepageSidebarFields", () => {
  it("keeps a switched-off section's configuration and restores it when switched on", () => {
    const composition = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      latest: { ...DEFAULT_HOMEPAGE_SETTINGS.latest, limit: 9 },
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={composition}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    expect(document.getElementById("homepage-latest-limit")).toHaveValue(9);
    fireEvent.click(screen.getByRole("checkbox", { name: "Latest stories" }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...composition,
      latest: { ...composition.latest, enabled: false },
    });

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={{
          ...composition,
          latest: { ...composition.latest, enabled: false },
        }}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    expect(document.getElementById("homepage-latest-limit")).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: "Latest stories" }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...composition,
      latest: { ...composition.latest, enabled: true },
    });

    // The page form stores the change and re-renders; the preserved limit comes back with the section.
    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={composition}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    expect(document.getElementById("homepage-latest-limit")).toHaveValue(9);
  });

  it("scopes the carousel switch to the active template and keeps the other preference", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    // Default: Minimal is hidden, Magazine is shown. The active template here is Minimal.
    const control = screen.getByRole("checkbox", {
      name: "Featured carousel",
    });
    expect(control).not.toBeChecked();
    expect(screen.getByText(/Applies to Minimal/)).toBeInTheDocument();

    fireEvent.click(control);
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        visibleOn: { minimal: true, magazine: true },
      },
    });

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          carousel: {
            ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
            visibleOn: { minimal: true, magazine: true },
          },
        }}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Featured carousel" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_HOMEPAGE_SETTINGS,
      carousel: {
        ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
        enabled: true,
        visibleOn: { minimal: false, magazine: true },
      },
    });
  });

  it("shows the Magazine-only switches only when Magazine is the public template", () => {
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={minimalSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("checkbox", { name: "Category sections" }),
    ).toBeNull();
    expect(
      screen.queryByRole("checkbox", { name: "Headlines ticker" }),
    ).toBeNull();
    expect(screen.queryByText("Magazine only")).toBeNull();

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: "Category sections" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Headlines ticker" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Magazine only")).toBeNull();
  });

  it("keeps Magazine-only settings unchanged while Minimal is active and restores them on Magazine", () => {
    const configured = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      categories: { enabled: true, categoryIds: ["cat-1"] },
      ticker: { enabled: true, postIds: ["post-1", "post-2"] },
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={configured}
        website={minimalSite}
        onChangeAction={onChange}
      />,
    );

    // Hiding a section is a render-only change; the saved configuration is not written.
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={configured}
        website={magazineSite}
        onChangeAction={onChange}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: "Category sections" }),
    ).toBeChecked();
    expect(screen.getByText(/2 of 12 selected/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the headline count and picker pointer on the Headlines ticker row only when it is enabled", () => {
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          ticker: { ...DEFAULT_HOMEPAGE_SETTINGS.ticker, enabled: true },
        }}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(screen.getByText(/0 of 12 selected/)).toBeInTheDocument();

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(screen.queryByText(/0 of 12 selected/)).not.toBeInTheDocument();
  });

  it("keeps the Homepage sections panel expanded by default and changes no values when collapsed", () => {
    const onChange = vi.fn();
    render(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={magazineSite}
        onChangeAction={onChange}
      />,
    );

    const panel = screen.getByText("Homepage sections").closest("details");
    expect(panel).toHaveAttribute("open");

    fireEvent.click(screen.getByText("Homepage sections"));

    expect(panel).not.toHaveAttribute("open");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("places the Category sections picker under its switch only while the section is enabled", () => {
    const { rerender } = render(
      <HomepageSidebarFields
        sources={sources}
        value={DEFAULT_HOMEPAGE_SETTINGS}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(screen.queryByText("Category sections list")).toBeNull();

    rerender(
      <HomepageSidebarFields
        sources={sources}
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          categories: { enabled: true, categoryIds: [] },
        }}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(screen.getByText("Category sections list")).toBeVisible();
    expect(screen.getByText(/0 of 6 selected/)).toBeInTheDocument();
  });

  it("keeps the Headlines ticker picker in the sidebar with its selection count", () => {
    render(
      <HomepageSidebarFields
        sources={sources}
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          ticker: { enabled: true, postIds: ["post-1"] },
        }}
        website={magazineSite}
        onChangeAction={vi.fn()}
      />,
    );

    expect(screen.getByText(/1 of 12 selected/)).toBeInTheDocument();
  });
});
