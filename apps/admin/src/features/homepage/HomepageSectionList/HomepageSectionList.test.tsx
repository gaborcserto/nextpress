import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HomepageSectionList } from "./HomepageSectionList";

import type { HomepageSectionView } from "./HomepageSectionList";

function viewsByKey(): Record<
  "carousel" | "featured" | "categories",
  HomepageSectionView
> {
  return {
    carousel: {
      key: "carousel",
      title: "Featured carousel",
      summary: "Automatic · 3 slides",
      enabled: true,
      switchDisabled: false,
      onToggle: vi.fn(),
      body: <p>Carousel settings</p>,
    },
    featured: {
      key: "featured",
      title: "Featured stories",
      summary: "Automatic · Lead story",
      enabled: false,
      switchDisabled: false,
      onToggle: vi.fn(),
      body: <p>Featured settings</p>,
    },
    categories: {
      key: "categories",
      title: "Category sections",
      summary: "0 categories",
      note: "Not shown in Minimal",
      enabled: false,
      switchDisabled: false,
      onToggle: vi.fn(),
      body: <p>Category settings</p>,
    },
  };
}

function sections(): HomepageSectionView[] {
  const views = viewsByKey();

  return [views.carousel, views.featured, views.categories];
}

function orderOf(list: HTMLElement) {
  return within(list)
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

function handleFor(title: string) {
  return screen.getByRole("button", { name: `Drag ${title} to reorder` });
}

/** The section's visibility button: "Show … on the homepage" when hidden, "Hide … from the homepage" when shown. */
function visibilityName(section: string) {
  return new RegExp(`^(Show|Hide) ${section} (on|from) the homepage$`);
}

function visibilityButton(section: string) {
  return screen.getByRole("button", { name: visibilityName(section) });
}

describe("HomepageSectionList", () => {
  it("moves a section down with the handle, keeps every section once, and reports the new position", () => {
    const onOrderChange = vi.fn();

    render(
      <HomepageSectionList
        sections={sections()}
        disabled={false}
        onOrderChange={onOrderChange}
      />,
    );

    fireEvent.keyDown(handleFor("Featured carousel"), { key: "ArrowDown" });

    expect(onOrderChange).toHaveBeenLastCalledWith([
      "featured",
      "carousel",
      "categories",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Featured carousel moved to position 2 of 3.",
    );
  });

  it("ignores an arrow key that would move the first or last card outside the list", () => {
    const onOrderChange = vi.fn();

    render(
      <HomepageSectionList
        sections={sections()}
        disabled={false}
        onOrderChange={onOrderChange}
      />,
    );

    fireEvent.keyDown(handleFor("Featured carousel"), { key: "ArrowUp" });
    fireEvent.keyDown(handleFor("Category sections"), { key: "ArrowDown" });

    expect(onOrderChange).not.toHaveBeenCalled();
  });

  it("keeps keyboard focus on the moved card's handle after it moves", () => {
    const views = viewsByKey();
    const onOrderChange = vi.fn();
    const { rerender } = render(
      <HomepageSectionList
        sections={[views.carousel, views.featured, views.categories]}
        disabled={false}
        onOrderChange={onOrderChange}
      />,
    );

    fireEvent.keyDown(handleFor("Featured stories"), { key: "ArrowUp" });
    // The parent stores the new order and renders it back.
    rerender(
      <HomepageSectionList
        sections={[views.featured, views.carousel, views.categories]}
        disabled={false}
        onOrderChange={onOrderChange}
      />,
    );

    expect(handleFor("Featured stories")).toHaveFocus();
  });

  it("does not reorder while disabled", () => {
    const onOrderChange = vi.fn();

    render(
      <HomepageSectionList
        sections={sections()}
        disabled
        onOrderChange={onOrderChange}
      />,
    );

    expect(handleFor("Featured carousel")).toBeDisabled();
    fireEvent.keyDown(handleFor("Featured carousel"), { key: "ArrowDown" });

    expect(onOrderChange).not.toHaveBeenCalled();
  });

  it("lists the cards in the given order, each with its switch and summary", () => {
    render(
      <HomepageSectionList
        sections={sections()}
        disabled={false}
        onOrderChange={vi.fn()}
      />,
    );

    const list = screen.getByRole("list");
    expect(orderOf(list)).toEqual([
      "Featured carousel",
      "Featured stories",
      "Category sections",
    ]);
    expect(visibilityButton("Featured carousel")).toHaveAccessibleName(
      /^Hide /,
    );
    expect(screen.getByText("Automatic · 3 slides")).toBeInTheDocument();
  });

  it("names no up or down buttons, so the handle is the only reorder control", () => {
    render(
      <HomepageSectionList
        sections={sections()}
        disabled={false}
        onOrderChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /^Move .* (up|down)$/ }),
    ).toBeNull();
  });
});
