import { isPagePath, pageLayouts } from "@nextpress/shared/content";
import { z } from "zod";

import { isSystemPage } from "@/features/pages/system-page";
import { apiFetch } from "@/lib/api";

import type { MenuTranslate } from "./menu-types";

type MenuGroupEntry = {
  id: string;
  title: string;
  href?: string;
  status?: "DRAFT" | "PUBLISHED";
  publishedAt?: string | null;
  systemPage?: boolean;
};

export type MenuDestination = MenuGroupEntry & { href: string };

export type MenuGroup = {
  title: string;
  kind: "content" | "taxonomy";
  entries: MenuGroupEntry[];
};

export type MenuTaxonomy = { id: string; title: string };

export type MenuDestinationData = {
  groups: MenuGroup[];
  destinations: MenuDestination[];
  taxonomies: MenuTaxonomy[];
};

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
const taxonomyResults = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

type ContentEntry = z.infer<typeof contentResults>["items"][number];

const maxPagePathDepth = 8;

export async function loadMenuDestinations(
  search: string,
  translate: MenuTranslate,
  signal: AbortSignal,
): Promise<MenuDestinationData> {
  const sources = await fetchDestinationSources(search, signal);

  return destinationData(sources, translate);
}

async function fetchDestinationSources(search: string, signal: AbortSignal) {
  const query = new URLSearchParams({ limit: "100" });

  if (search.trim()) {
    query.set("q", search.trim());
  }

  const paths = [
    `pages?${query}`,
    `post?${query}`,
    `admin/tags?${query}&type=CATEGORY`,
    `admin/tags?${query}&type=TAG`,
  ];

  return Promise.all(
    paths.map(async (path) => {
      const response = await apiFetch(`/api/${path}`, { signal });

      if (!response.ok) {
        throw new Error("Unable to load menu destinations");
      }

      return response.json();
    }),
  ).then(([pages, posts, categories, tags]) => ({
    pages,
    posts,
    categories,
    tags,
  }));
}

function destinationData(
  sources: Record<"pages" | "posts" | "categories" | "tags", unknown>,
  translate: MenuTranslate,
): MenuDestinationData {
  const pageDestinations = pageDestinationsFrom(
    contentResults.parse(sources.pages).items,
  );
  const postDestinations = postDestinationsFrom(
    contentResults.parse(sources.posts).items,
  );
  const categoryEntries = taxonomyEntries(sources.categories);
  const tagEntries = taxonomyEntries(sources.tags);

  return {
    groups: [
      {
        title: translate("general.navigation.pages"),
        kind: "content",
        entries: pageDestinations,
      },
      {
        title: translate("general.navigation.posts"),
        kind: "content",
        entries: postDestinations,
      },
      {
        title: translate("menus.categories"),
        kind: "taxonomy",
        entries: categoryEntries,
      },
      {
        title: translate("menus.tags"),
        kind: "taxonomy",
        entries: tagEntries,
      },
    ],
    destinations: [...pageDestinations, ...postDestinations],
    taxonomies: [...categoryEntries, ...tagEntries],
  };
}

function taxonomyEntries(source: unknown): MenuTaxonomy[] {
  return taxonomyResults
    .parse(source)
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
    systemPage: isSystemPage(page.layout, page.slug),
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

  if (page.layout === pageLayouts.home && !page.parentId) {
    pagePaths.set(id, "/");

    return "/";
  }

  if (page.layout === pageLayouts.posts) {
    pagePaths.set(id, "/posts");

    return "/posts";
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
