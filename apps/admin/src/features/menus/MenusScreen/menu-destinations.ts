import { isPagePath, pageLayouts } from "@nextpress/shared/content";
import { z } from "zod";

import { isSystemPage } from "@/features/pages/system-page";
import { apiFetch } from "@/lib/api";

import type { MenuTranslate } from "./menu-types";

export type MenuGroupEntry = {
  id: string;
  title: string;
  href?: string;
  status?: "DRAFT" | "PUBLISHED";
  publishedAt?: string | null;
  systemPage?: boolean;
};

export type MenuDestination = MenuGroupEntry & { href: string };

/** A list the picker can page through: each page is one bounded request. */
export type MenuSourceKind = "pages" | "posts" | "categories" | "tags";

export type MenuGroup = {
  title: string;
  kind: "content" | "taxonomy";
  entries: MenuGroupEntry[];
  /** The list behind this group, when it can load more entries. */
  source: MenuSourceKind | null;
  hasMore: boolean;
};

export type MenuTaxonomy = { id: string; title: string };

export type MenuDestinationData = {
  groups: MenuGroup[];
  destinations: MenuDestination[];
  taxonomies: MenuTaxonomy[];
};

/** Raw entries of every list, accumulated across the pages the picker has loaded. */
export type MenuDestinationSources = Record<MenuSourceKind, unknown[]> & {
  homepage: unknown;
};

/** The next page of each list to request, or null once every entry has been loaded. */
export type MenuNextPages = Record<MenuSourceKind, number | null>;

// Matches the API page size limit: every request stays bounded.
export const menuDestinationPageSize = 100;

const contentResults = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      type: z.enum(["PAGE", "POST"]),
      layout: z.string().optional(),
      parentId: z.string().nullable().optional(),
      status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
      publishedAt: z.string().nullable().optional(),
    }),
  ),
});
const homepageResult = z.object({
  id: z.string().nullable(),
  title: z.string().nullable(),
  status: z.enum(["DRAFT", "PUBLISHED"]).nullable(),
});
const taxonomyResults = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});
const listPage = z.object({
  items: z.array(z.unknown()),
  pages: z.number().int().nonnegative().optional(),
});

type ContentEntry = z.infer<typeof contentResults>["items"][number];

const maxPagePathDepth = 8;

export type MenuDestinationLoad = {
  sources: MenuDestinationSources;
  nextPages: MenuNextPages;
};

/** The first page of every list, plus the Homepage, for the picker search. */
export async function loadMenuDestinationPages(
  search: string,
  signal: AbortSignal,
): Promise<MenuDestinationLoad> {
  const [pages, posts, categories, tags, homepage] = await Promise.all([
    fetchSourcePage("pages", search, 1, signal),
    fetchSourcePage("posts", search, 1, signal),
    fetchSourcePage("categories", search, 1, signal),
    fetchSourcePage("tags", search, 1, signal),
    fetchJson("pages?select=homepage", signal),
  ]);

  return {
    sources: {
      pages: pages.items,
      posts: posts.items,
      categories: categories.items,
      tags: tags.items,
      homepage,
    },
    nextPages: {
      pages: pages.nextPage,
      posts: posts.nextPage,
      categories: categories.nextPage,
      tags: tags.nextPage,
    },
  };
}

/** The next page of one list. The caller appends it to the entries it already holds. */
export function loadMenuSourceNextPage(
  kind: MenuSourceKind,
  search: string,
  page: number,
  signal: AbortSignal,
) {
  return fetchSourcePage(kind, search, page, signal);
}

async function fetchSourcePage(
  kind: MenuSourceKind,
  search: string,
  page: number,
  signal: AbortSignal,
) {
  const body = listPage.parse(
    await fetchJson(sourcePath(kind, search, page), signal),
  );
  const hasNext = body.pages !== undefined && page < body.pages;

  return { items: body.items, nextPage: hasNext ? page + 1 : null };
}

function sourcePath(kind: MenuSourceKind, search: string, page: number) {
  const query = new URLSearchParams({
    limit: String(menuDestinationPageSize),
    page: String(page),
  });

  if (search.trim()) {
    query.set("q", search.trim());
  }

  switch (kind) {
    case "pages":
      return `pages?${query}`;
    case "posts":
      return `post?${query}`;
    case "categories":
      return `admin/tags?${query}&type=CATEGORY`;
    case "tags":
      return `admin/tags?${query}&type=TAG`;
  }
}

async function fetchJson(path: string, signal: AbortSignal) {
  const response = await apiFetch(`/api/${path}`, { signal });

  if (!response.ok) {
    throw new Error("Unable to load menu destinations");
  }

  return response.json();
}

/** Builds the picker groups from every loaded page. Hierarchy paths need all parents, so this runs on the full set. */
export function buildMenuDestinations(
  sources: MenuDestinationSources,
  nextPages: MenuNextPages,
  translate: MenuTranslate,
): MenuDestinationData {
  const siteEntries = homepageEntries(sources.homepage);
  const pageDestinations = pageDestinationsFrom(
    contentResults.parse({ items: sources.pages }).items,
  );
  const postDestinations = postDestinationsFrom(
    contentResults.parse({ items: sources.posts }).items,
  );
  const categoryEntries = taxonomyEntries(sources.categories);
  const tagEntries = taxonomyEntries(sources.tags);

  return {
    groups: [
      {
        title: translate("menus.sitePages"),
        kind: "content",
        entries: siteEntries,
        source: null,
        hasMore: false,
      },
      {
        title: translate("general.navigation.pages"),
        kind: "content",
        entries: pageDestinations,
        source: "pages",
        hasMore: nextPages.pages !== null,
      },
      {
        title: translate("general.navigation.posts"),
        kind: "content",
        entries: postDestinations,
        source: "posts",
        hasMore: nextPages.posts !== null,
      },
      {
        title: translate("menus.categories"),
        kind: "taxonomy",
        entries: categoryEntries,
        source: "categories",
        hasMore: nextPages.categories !== null,
      },
      {
        title: translate("menus.tags"),
        kind: "taxonomy",
        entries: tagEntries,
        source: "tags",
        hasMore: nextPages.tags !== null,
      },
    ],
    destinations: [...siteEntries, ...pageDestinations, ...postDestinations],
    taxonomies: [...categoryEntries, ...tagEntries],
  };
}

/** The Homepage is the public site root, so it is linked as "/" under Site pages. */
function homepageEntries(source: unknown): MenuDestination[] {
  const homepage = homepageResult.parse(source);

  if (!homepage.id || !homepage.title) {
    return [];
  }

  return [
    {
      id: homepage.id,
      title: homepage.title,
      href: "/",
      status: homepage.status ?? undefined,
      systemPage: true,
    },
  ];
}

function taxonomyEntries(items: unknown[]): MenuTaxonomy[] {
  return taxonomyResults
    .parse({ items })
    .items.map(({ id, name }) => ({ id, title: name }));
}

function pageDestinationsFrom(pageEntries: ContentEntry[]): MenuDestination[] {
  const pagePaths = new Map<string, string>();
  const pageById = new Map(pageEntries.map((page) => [page.id, page]));

  return pageEntries.map((page) => ({
    id: page.id,
    title: page.title,
    href:
      resolvePagePath(page.id, pageById, pagePaths) ?? `/pages/${page.slug}`,
    status: page.status,
    publishedAt: page.publishedAt,
    systemPage: isSystemPage(page.layout),
  }));
}

function postDestinationsFrom(postEntries: ContentEntry[]): MenuDestination[] {
  return postEntries.map((post) => ({
    id: post.id,
    title: post.title,
    href: `/posts/${post.slug}`,
    status: post.status,
    publishedAt: post.publishedAt,
  }));
}

// Resolves a page's public path from its ancestors; the cache memoizes resolved
// paths and the depth limit guards against malformed parent cycles.
function resolvePagePath(
  id: string,
  pageById: Map<string, ContentEntry>,
  pagePaths: Map<string, string>,
  depth = 0,
): string | null {
  if (pagePaths.has(id)) {
    return pagePaths.get(id) ?? null;
  }

  const page = pageById.get(id);

  if (!page || depth >= maxPagePathDepth) {
    return null;
  }

  // Posts list pages keep their own URL, mirroring the public canonical path.
  if (page.layout === pageLayouts.posts) {
    const path = `/pages/${page.slug}`;

    pagePaths.set(id, path);

    return path;
  }

  const parentPath = page.parentId
    ? resolvePagePath(page.parentId, pageById, pagePaths, depth + 1)
    : "";
  const segments = [
    ...(parentPath && parentPath !== "/"
      ? parentPath.split("/").filter(Boolean)
      : []),
    page.slug,
  ];
  const path = isPagePath(segments) ? `/${segments.join("/")}` : null;

  if (path) {
    pagePaths.set(id, path);
  }

  return path;
}
