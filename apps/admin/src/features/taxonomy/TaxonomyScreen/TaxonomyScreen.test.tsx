import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, expect, it, vi } from "vitest";

import { AdminLocaleProvider, setAdminLocale } from "@/lib/i18n/admin-locale";

import TaxonomyScreen from "./TaxonomyScreen";

const navigation = vi.hoisted(() => ({ query: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
  usePathname: () => "/admin/taxonomy",
  useRouter: () => ({ push: navigation.push, replace: vi.fn() }),
}));

function renderTaxonomy(locale?: "en" | "hu") {
  const cache = new Map();

  return render(
    <SWRConfig value={{ provider: () => cache }}>
      {locale ? (
        <AdminLocaleProvider locale={locale}>
          <TaxonomyScreen />
        </AdminLocaleProvider>
      ) : (
        <TaxonomyScreen />
      )}
    </SWRConfig>,
  );
}

function listResponse(
  items: { id: string; name: string; slug: string; usedCount: number }[],
) {
  return Response.json({
    items,
    page: 1,
    limit: 50,
    total: items.length,
    pages: items.length ? 1 : 0,
  });
}

afterEach(() => {
  setAdminLocale("en");
  navigation.query = "";
  navigation.push.mockClear();
  vi.unstubAllGlobals();
});

async function openRowMenu(title: string) {
  return screen.findByRole("group", { name: `Actions for ${title}` });
}

async function chooseRowAction(title: string, action: string) {
  const menu = await openRowMenu(title);
  fireEvent.click(within(menu).getByRole("button", { name: action }));
}

it("announces loading without showing an empty state", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  renderTaxonomy();
  expect(screen.getByRole("status")).toHaveTextContent(/Loading tags/);
  expect(screen.getByRole("link", { name: "Categories" })).toBeVisible();
  expect(screen.queryByText("No tags yet")).not.toBeInTheDocument();
});

it("renders records, slugs, and zero, single, and multiple post usage counts", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      listResponse([
        { id: "many", name: "Many", slug: "many-tag", usedCount: 3 },
        { id: "one", name: "One", slug: "one-tag", usedCount: 1 },
        { id: "unused", name: "Unused", slug: "unused-tag", usedCount: 0 },
      ]),
    ),
  );
  renderTaxonomy();
  const menu = await openRowMenu("Many");
  expect(within(menu).getByRole("button", { name: "Delete" })).toBeEnabled();
  fireEvent.keyDown(menu, { key: "Escape" });
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows).toHaveLength(3);

  for (const [index, name, slug, count] of [
    [0, "Many", "many-tag", "3"],
    [1, "One", "one-tag", "1"],
    [2, "Unused", "unused-tag", "0"],
  ] as const) {
    expect(within(rows[index]).getAllByText(name)[0]).toBeInTheDocument();
    expect(within(rows[index]).getByText(slug)).toBeInTheDocument();
    expect(within(rows[index]).getByText(count)).toBeInTheDocument();
  }

  expect(
    within(rows[2]).getByText("Unused", { selector: ".admin-badge" }),
  ).toBeVisible();
  expect(
    within(rows[0]).queryByText("Unused", { selector: ".admin-badge" }),
  ).toBeNull();

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it.each([
  ["TAG", "en", "No tags yet", "Create tags to help classify your content."],
  [
    "CATEGORY",
    "en",
    "No categories yet",
    "Create categories to organize your content.",
  ],
  [
    "TAG",
    "hu",
    "Még nincsenek címkék",
    "Hozzon létre címkéket a tartalmak besorolásához.",
  ],
  [
    "CATEGORY",
    "hu",
    "Még nincsenek kategóriák",
    "Hozzon létre kategóriákat a tartalmak rendszerezéséhez.",
  ],
] as const)(
  "explains an empty %s collection in %s",
  async (type, locale, heading, description) => {
    navigation.query = `type=${type}`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([])));

    renderTaxonomy(locale);

    const emptyHeading = await screen.findByRole("heading", { name: heading });
    const status = emptyHeading.closest('[role="status"]');

    expect(status).toHaveTextContent(description);
    expect(status?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByRole("searchbox", {
        name: locale === "hu" ? "Keresés" : "Search",
      }),
    ).toBeVisible();
  },
);

it.each([
  [
    "TAG",
    "en",
    "No matching tags",
    "Try a different search term.",
    "No tags yet",
  ],
  [
    "CATEGORY",
    "en",
    "No matching categories",
    "Try a different search term.",
    "No categories yet",
  ],
  [
    "TAG",
    "hu",
    "Nincs egyező címke",
    "Próbálkozzon másik keresőkifejezéssel.",
    "Még nincsenek címkék",
  ],
  [
    "CATEGORY",
    "hu",
    "Nincs egyező kategória",
    "Próbálkozzon másik keresőkifejezéssel.",
    "Még nincsenek kategóriák",
  ],
] as const)(
  "suggests another search when %s has no matching records in %s",
  async (type, locale, heading, description, emptyHeading) => {
    navigation.query = `type=${type}&q=missing`;
    setAdminLocale(locale);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([])));

    renderTaxonomy();

    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
    expect(screen.getByText(description)).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: emptyHeading }),
    ).not.toBeInTheDocument();
  },
);

it("edits a tag name and slug in place and refreshes the list", async () => {
  const fetch = vi
    .fn()
    .mockImplementation((input: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return Promise.resolve(Response.json({ ok: true, data: {} }));
      }

      return Promise.resolve(
        listResponse([
          { id: "tag-id", name: "News", slug: "news", usedCount: 2 },
        ]),
      );
    });
  vi.stubGlobal("fetch", fetch);
  renderTaxonomy();

  await chooseRowAction("News", "Edit");
  const dialog = screen.getByRole("dialog", { name: "Edit tag" });
  expect(dialog).toHaveClass("taxonomy-dialog");
  expect(dialog.firstElementChild).toHaveClass("admin-dialog-header");
  expect(screen.getByRole("heading", { name: "Edit tag" })).toHaveAttribute(
    "id",
    dialog.getAttribute("aria-labelledby"),
  );
  const closeButton = within(dialog).getByRole("button", {
    name: "Close dialog",
  });
  expect(closeButton.querySelector("svg")).toBeInTheDocument();
  expect(within(dialog).queryByLabelText("Record ID")).not.toBeInTheDocument();
  expect(dialog.querySelector("details")).not.toBeInTheDocument();

  fireEvent.click(closeButton);
  await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  await chooseRowAction("News", "Edit");

  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("News");
  expect(screen.getByRole("textbox", { name: "Slug" })).toHaveValue("news");
  expect(
    within(dialog).getByRole("button", { name: "Cancel" }).querySelector("svg"),
  ).toBeInTheDocument();
  expect(
    within(dialog)
      .getByRole("button", { name: "Save changes" })
      .querySelector("svg"),
  ).toBeInTheDocument();
  // An untouched tag has nothing to save, so Save stays disabled until a value changes.
  expect(
    within(dialog).getByRole("button", { name: "Save changes" }),
  ).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Latest News" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Slug" }), {
    target: { value: "latest-news" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/tags/tag-id",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "Latest News", slug: "latest-news" }),
      }),
    ),
  );
});

it("loads categories, applies search immediately, and sorts usage from the column header", async () => {
  navigation.query = "type=CATEGORY&page=2";
  const fetch = vi.fn().mockImplementation(() =>
    Response.json({
      items: [{ id: "news", name: "News", slug: "news", usedCount: 12 }],
      page: 2,
      limit: 50,
      total: 51,
      pages: 2,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  renderTaxonomy();

  expect(
    await screen.findByRole("table", { name: "Categories" }),
  ).toHaveTextContent("News");
  expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  expect(
    screen.queryByRole("button", { name: "Create tag" }),
  ).not.toBeInTheDocument();
  expect(fetch.mock.calls[0]?.[0]).toBe("/api/admin/tags?page=2&type=CATEGORY");
  expect(
    screen.getByRole("link", { name: "Categories", current: "page" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Tags" })).toHaveAttribute(
    "href",
    "/admin/taxonomy?type=TAG",
  );

  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
    target: { value: "News" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit search" }));
  expect(navigation.push).toHaveBeenCalledWith(
    "/admin/taxonomy?type=CATEGORY&q=News",
    { scroll: false },
  );

  fireEvent.click(screen.getByRole("button", { name: "Posts" }));

  expect(navigation.push).toHaveBeenCalledWith(
    "/admin/taxonomy?type=CATEGORY&sort=usedCount&direction=asc",
    { scroll: false },
  );
});

it("toggles the active taxonomy column direction", async () => {
  navigation.query = "type=TAG&sort=slug&direction=asc";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([])));
  renderTaxonomy();

  const slugHeader = await screen.findByRole("columnheader", { name: /Slug/ });
  expect(slugHeader).toHaveAttribute("aria-sort", "ascending");
  fireEvent.click(within(slugHeader).getByRole("button", { name: /Slug/ }));

  expect(navigation.push).toHaveBeenCalledWith(
    "/admin/taxonomy?type=TAG&sort=slug&direction=desc",
    { scroll: false },
  );
});

it("keeps the category form open and displays a duplicate rejection", async () => {
  navigation.query = "type=CATEGORY";
  const fetch = vi.fn((_input: string, init?: RequestInit) =>
    Promise.resolve(
      init?.method === "POST"
        ? Response.json(
            { error: "This taxonomy slug already exists" },
            { status: 409 },
          )
        : listResponse([]),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  renderTaxonomy();

  fireEvent.click(screen.getByRole("button", { name: "Create category" }));
  const dialog = screen.getByRole("dialog", { name: "Create category" });
  expect(dialog).toHaveClass("taxonomy-dialog");
  expect(dialog.firstElementChild).toHaveClass("admin-dialog-header");
  expect(
    screen.getByRole("heading", { name: "Create category" }),
  ).toHaveAttribute("id", dialog.getAttribute("aria-labelledby"));
  expect(
    within(dialog).getByRole("button", { name: "Close dialog" }),
  ).toBeVisible();
  expect(
    within(dialog).getByRole("button", { name: "Cancel" }).querySelector("svg"),
  ).toBeInTheDocument();
  expect(
    within(dialog)
      .getByRole("button", { name: "Create category" })
      .querySelector("svg"),
  ).toBeInTheDocument();
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), {
    target: { value: "Latest News" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Create category" }),
  );

  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "This taxonomy slug already exists",
  );
  expect(fetch).toHaveBeenCalledWith(
    "/api/admin/tags",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Latest News", slug: "latest-news" }),
    }),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
  await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  fireEvent.click(screen.getByRole("button", { name: "Create category" }));
  expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue("");
});

it.each([401, 403, 500])(
  "shows an error instead of empty taxonomy for HTTP %s and can retry",
  async (status) => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ error: "Request failed" }, { status }),
        )
        .mockResolvedValueOnce(listResponse([])),
    );
    renderTaxonomy();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      status === 500
        ? "Unable to load tags"
        : "Sign in with an authorized admin account",
    );
    expect(screen.queryByText("No tags yet")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Categories" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No tags yet")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

it.each(["network", "malformed"])(
  "shows an error for a %s failure",
  async (failure) => {
    vi.stubGlobal(
      "fetch",
      failure === "network"
        ? vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
        : vi.fn().mockResolvedValue(Response.json({ unexpected: true })),
    );
    renderTaxonomy();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load tags",
    );
    expect(screen.queryByText("No tags yet")).not.toBeInTheDocument();
  },
);

it("deletes every selected tag from one confirmation", async () => {
  const deleted: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") {
        deleted.push(url);

        return Response.json({ message: "Deleted successfully" });
      }

      return listResponse([
        { id: "alpha", name: "Alpha", slug: "alpha", usedCount: 0 },
        { id: "beta", name: "Beta", slug: "beta", usedCount: 2 },
      ]);
    }),
  );
  renderTaxonomy();

  fireEvent.click(
    await screen.findByRole("checkbox", {
      name: "Select all rows on this page",
    }),
  );
  fireEvent.click(
    screen
      .getAllByRole("button", { name: "Delete" })
      .find((button) => !button.hasAttribute("title"))!,
  );
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "You are about to delete 2 items.",
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
  );

  await waitFor(() => expect(deleted).toHaveLength(2));
  expect(deleted).toEqual(["/api/admin/tags/alpha", "/api/admin/tags/beta"]);
});

it("places the Tags / Categories switch before the search field in the toolbar", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([])));
  renderTaxonomy();

  const sections = await screen.findByRole("navigation", {
    name: /sections|Taxonómia|szakasz/i,
  });

  const search = screen.getByRole("searchbox");

  expect(
    sections.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
