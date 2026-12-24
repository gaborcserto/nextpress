import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock("@/lib/api", () => ({ apiFetch }));

import {
  buildMenuDestinations,
  loadMenuDestinationPages,
  loadMenuSourceNextPage,
} from "./menu-destinations";
import { useMenuDestinations } from "./use-menu-destinations";

const translate = (key: string) =>
  ({
    "menus.sitePages": "Site pages",
    "general.navigation.pages": "Pages",
    "general.navigation.posts": "Posts",
    "menus.categories": "Categories",
    "menus.tags": "Tags",
  })[key] ?? key;

function respond(body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

// The longest matching prefix wins, so "pages?select=homepage" is never served by "pages?".
function serveSources(sources: Record<string, unknown>) {
  apiFetch.mockImplementation((path: string) => {
    const key = Object.keys(sources)
      .filter((prefix) => path.startsWith(prefix))
      .sort((a, b) => b.length - a.length)[0];

    return respond(key ? sources[key] : { items: [], id: null, title: null });
  });
}

async function loadAll(search = "") {
  const load = await loadMenuDestinationPages(
    search,
    new AbortController().signal,
  );

  return {
    load,
    data: buildMenuDestinations(load.sources, load.nextPages, translate),
  };
}

function standardPage(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    title: id,
    slug: id,
    type: "PAGE",
    layout: "STANDARD",
    ...extra,
  };
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("menu destination groups", () => {
  it("lists the Homepage only under Site pages, linked to the site root", async () => {
    serveSources({
      "/api/pages?": { items: [standardPage("about")] },
      "/api/pages?select=homepage": {
        id: "home",
        title: "Home",
        status: "PUBLISHED",
      },
    });

    const { data } = await loadAll();
    const [sitePages, pages] = data.groups;

    expect(sitePages).toMatchObject({
      title: "Site pages",
      entries: [{ id: "home", title: "Home", href: "/", systemPage: true }],
    });
    expect(pages?.entries.map((entry) => entry.id)).toEqual(["about"]);
    expect(data.destinations.map((entry) => entry.id)).toEqual([
      "home",
      "about",
    ]);
  });

  it("links a Posts list page to its own URL, never to the built-in /posts archive", async () => {
    serveSources({
      "/api/pages?": {
        items: [
          {
            id: "news",
            title: "News",
            slug: "news-archive",
            type: "PAGE",
            layout: "POSTS",
          },
        ],
      },
      "/api/pages?select=homepage": { id: null, title: null, status: null },
    });

    const { data } = await loadAll();
    const pages = data.groups.find((group) => group.title === "Pages");

    expect(pages?.entries).toEqual([
      expect.objectContaining({
        id: "news",
        href: "/pages/news-archive",
        systemPage: false,
      }),
    ]);
    expect(data.destinations.find((entry) => entry.id === "news")?.href).toBe(
      "/pages/news-archive",
    );
  });

  it("omits the Homepage group entry when the installation has no Homepage", async () => {
    serveSources({
      "/api/pages?select=homepage": { id: null, title: null, status: null },
    });

    const { data } = await loadAll();

    expect(data.groups[0]?.entries).toEqual([]);
  });
});

describe("menu destination paging", () => {
  it("requests each list one bounded page at a time and rebuilds hierarchy paths across pages", async () => {
    apiFetch.mockImplementation((path: string) => {
      if (path.startsWith("/api/pages?select=homepage")) {
        return respond({ id: null, title: null, status: null });
      }

      if (path === "/api/pages?limit=100&page=2") {
        return respond({
          items: [
            standardPage("child", { slug: "child", parentId: "section" }),
          ],
          page: 2,
          pages: 2,
        });
      }

      if (path.startsWith("/api/pages?")) {
        return respond({
          items: [standardPage("section", { slug: "section" })],
          page: 1,
          pages: 2,
        });
      }

      return respond({ items: [], page: 1, pages: 1 });
    });

    const { load } = await loadAll();

    expect(load.nextPages.pages).toBe(2);
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/pages?limit=100&page=1",
      expect.anything(),
    );

    const next = await loadMenuSourceNextPage(
      "pages",
      "",
      2,
      new AbortController().signal,
    );

    const data = buildMenuDestinations(
      { ...load.sources, pages: [...load.sources.pages, ...next.items] },
      { ...load.nextPages, pages: next.nextPage },
      translate,
    );
    const pages = data.groups.find((group) => group.title === "Pages");

    expect(next.nextPage).toBeNull();
    expect(pages?.hasMore).toBe(false);
    expect(pages?.entries.find((entry) => entry.id === "child")?.href).toBe(
      "/section/child",
    );
  });

  it("loads the next page through the hook and stops offering it once the list is complete", async () => {
    apiFetch.mockImplementation((path: string) => {
      if (path.startsWith("/api/pages?select=homepage")) {
        return respond({ id: null, title: null, status: null });
      }

      if (path === "/api/pages?limit=100&page=2") {
        return respond({ items: [standardPage("second")], page: 2, pages: 2 });
      }

      if (path.startsWith("/api/pages?")) {
        return respond({ items: [standardPage("first")], page: 1, pages: 2 });
      }

      return respond({ items: [], page: 1, pages: 1 });
    });

    const { result } = renderHook(() => useMenuDestinations("", translate));

    await waitFor(() =>
      expect(result.current.groups[1]?.entries).toHaveLength(1),
    );
    expect(result.current.groups[1]).toMatchObject({
      source: "pages",
      hasMore: true,
    });

    act(() => {
      result.current.loadMore("pages");
    });

    await waitFor(() =>
      expect(
        result.current.groups[1]?.entries.map((entry) => entry.id),
      ).toEqual(["first", "second"]),
    );
    expect(result.current.groups[1]?.hasMore).toBe(false);
  });
});
