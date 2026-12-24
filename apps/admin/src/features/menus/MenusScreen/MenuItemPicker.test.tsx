import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createAdminTranslations } from "@/lib/i18n/messages";

import { MenuItemPicker } from "./MenuItemPicker";

import type { MenuGroup } from "./menu-destinations";
import type { MenuItemEdits } from "./use-menu-item-edits";

const translate = createAdminTranslations("en");

const groups: MenuGroup[] = [
  {
    title: "Site pages",
    kind: "content",
    source: null,
    hasMore: false,
    entries: [
      { id: "home", title: "Welcome home", href: "/", systemPage: true },
    ],
  },
  {
    title: "Pages",
    kind: "content",
    source: "pages",
    hasMore: false,
    entries: [{ id: "about", title: "About us", status: "PUBLISHED" }],
  },
  {
    title: "Posts",
    kind: "content",
    source: "posts",
    hasMore: false,
    entries: [],
  },
  {
    title: "Categories",
    kind: "taxonomy",
    source: "categories",
    hasMore: false,
    entries: [{ id: "news", title: "News" }],
  },
  {
    title: "Tags",
    kind: "taxonomy",
    source: "tags",
    hasMore: false,
    entries: [],
  },
];

function renderPicker(
  overrides: { search?: string; onSearchChange?: () => void } = {},
) {
  const edits: MenuItemEdits = {
    addItems: vi.fn(() => []),
    patchItem: vi.fn(),
    removeItem: vi.fn(),
    changeParent: vi.fn(),
    applyMenuItems: vi.fn(),
  };
  const onSearchChange = overrides.onSearchChange ?? vi.fn();

  render(
    <MenuItemPicker
      search={overrides.search ?? ""}
      onSearchChange={onSearchChange}
      groups={groups}
      full={false}
      edits={edits}
      onLoadMore={vi.fn()}
      loadingMore={null}
      translate={translate}
    />,
  );

  return { edits };
}

describe("MenuItemPicker", () => {
  it("shows one content-type selector, and includes the Homepage among the pages", () => {
    renderPicker();

    expect(
      screen.getByRole("group", { name: "Content type" }),
    ).toBeInTheDocument();
    const pages = screen.getByRole("group", { name: "Pages" });

    expect(within(pages).getByText("Welcome home")).toBeInTheDocument();
    expect(within(pages).getByText("System page")).toBeInTheDocument();
    expect(within(pages).getByText("About us")).toBeInTheDocument();
  });

  it("switches to another content type, names the search for it, and hides the others", () => {
    renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "Categories" }));

    expect(
      screen.getByRole("searchbox", { name: "Search Categories" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Categories" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("About us")).toBeNull();
  });

  it("adds the checked entries with one action for the active content type", () => {
    const { edits } = renderPicker();

    fireEvent.click(screen.getByRole("checkbox", { name: /About us/ }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add selected" }));

    expect(edits.addItems).toHaveBeenCalledWith("content", [
      { label: "About us", value: "about" },
    ]);
  });

  it("explains an empty content type with a localized empty state, not a collapsed list", () => {
    renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "Posts" }));

    expect(screen.getByRole("status")).toHaveTextContent("Nothing to add");
    expect(
      screen.getByText("No published items to show here yet."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Posts" })).toBeNull();
  });

  it("keeps Custom link and Group at the bottom of the panel", () => {
    renderPicker();

    const custom = screen.getByRole("button", { name: "Custom link" });
    const group = screen.getByRole("button", { name: "Group" });
    const add = screen.getByRole("button", { name: "Add selected" });

    expect(
      add.compareDocumentPosition(custom) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      custom.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
