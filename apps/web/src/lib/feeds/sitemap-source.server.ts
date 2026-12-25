import "server-only";

import {
  PublicCategoryBatchSchema,
  PublicContentIndexSchema,
  PublicTagBatchSchema,
} from "@nextpress/shared/api-contracts";

import { fetchPublic } from "@/lib/content/public-api.server";

import { SITEMAP_URL_LIMIT, type SitemapEntry } from "./sitemap";
import { canonicalUrl } from "./urls";

import type { z } from "zod";

type ContentIndexItem = z.infer<
  typeof PublicContentIndexSchema
>["items"][number];

type PagePlan = {
  pageSize: number;
  maxOffset: number;
  overflowMessage: string;
};

const contentPlan: PagePlan = {
  pageSize: 100,
  // The content index accepts offsets up to 10,000, so its reachable window ends at 10,100 items.
  maxOffset: 10_000,
  overflowMessage: "Sitemap exceeds the supported content index window",
};
const categoryPlan: PagePlan = {
  pageSize: 50,
  maxOffset: 100_000,
  overflowMessage: "Category directory exceeds the supported window",
};
const tagPlan: PagePlan = {
  pageSize: 50,
  maxOffset: 100_000,
  overflowMessage: "Tag directory exceeds the supported window",
};

/**
 * Canonical public URLs for the sitemap, from the published snapshot the public API exposes.
 * Drafts, working copies and unpublished content never reach this list. Archives are listed only
 * when the public directories report published items for them.
 */
export async function collectSitemapEntries(
  origin: URL,
): Promise<SitemapEntry[]> {
  const entries = new Map<string, SitemapEntry>();

  const add = (path: string, lastModified?: string) => {
    const url = canonicalUrl(origin, path);

    if (!entries.has(url)) {
      entries.set(url, lastModified ? { url, lastModified } : { url });
    }
  };
  const content = await readContentIndex();

  add("/", content.find((item) => item.canonicalPath === "/")?.updatedAt);
  add("/posts");
  add("/tags");

  for (const item of content) {
    if (item.type === "POST") {
      add(`/posts/${item.slug}`, item.updatedAt);
    } else if (item.canonicalPath && item.canonicalPath !== "/") {
      add(item.canonicalPath, item.updatedAt);
    }
  }

  for (const slug of await readCategorySlugs()) {
    add(`/categories/${slug}`);
  }

  for (const slug of await readTagSlugs()) {
    add(`/tags/${slug}`);
  }

  if (entries.size > SITEMAP_URL_LIMIT) {
    throw new Error("Sitemap exceeds the sitemap protocol URL limit");
  }

  return [...entries.values()];
}

function readContentIndex(): Promise<ContentIndexItem[]> {
  return readPaged(contentPlan, async (offset) => {
    const batch = await fetchPublic(
      `content?limit=${contentPlan.pageSize}&offset=${offset}`,
      PublicContentIndexSchema,
    );

    return { items: batch.items, hasMore: batch.hasMore };
  });
}

function readCategorySlugs(): Promise<string[]> {
  return readPaged(categoryPlan, async (offset) => {
    const batch = await fetchPublic(
      `categories?limit=${categoryPlan.pageSize}&offset=${offset}`,
      PublicCategoryBatchSchema,
    );

    return {
      items: batch.categories.map(({ slug }) => slug),
      hasMore: batch.hasMore,
    };
  });
}

function readTagSlugs(): Promise<string[]> {
  return readPaged(tagPlan, async (offset) => {
    const batch = await fetchPublic(
      `tags?limit=${tagPlan.pageSize}&offset=${offset}`,
      PublicTagBatchSchema,
    );

    return {
      items: batch.tags.map(({ slug }) => slug),
      hasMore: batch.hasMore,
    };
  });
}

/**
 * Walks offsets until the API reports no more items. Exceeding the window throws: a silently
 * truncated sitemap or feed would look complete to the crawler that reads it.
 */
async function readPaged<T>(
  plan: PagePlan,
  fetchPage: (offset: number) => Promise<{ items: T[]; hasMore: boolean }>,
): Promise<T[]> {
  const items: T[] = [];

  for (let offset = 0; offset <= plan.maxOffset; offset += plan.pageSize) {
    const page = await fetchPage(offset);

    items.push(...page.items);

    if (!page.hasMore) {
      return items;
    }
  }

  throw new Error(plan.overflowMessage);
}
