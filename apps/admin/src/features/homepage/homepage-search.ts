import {
  ContentListSchema,
  TaxonomyListSchema,
} from "@nextpress/shared/api-contracts";

import { jsonFetcher } from "@/lib/api";

import type { z } from "zod";

import type { SelectorOption } from "./HomepageSelector/HomepageSelector";

const TaxonomyOptionsSchema = TaxonomyListSchema.pick({ items: true });

async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
) {
  return schema.parse(await jsonFetcher<unknown>(url, { signal }));
}

/** Published stories only; drafts and scheduled stories never appear in a homepage picker. */
export async function searchPublishedStories(
  query: string,
  signal: AbortSignal,
  formatDate: (value: Date) => string,
): Promise<SelectorOption[]> {
  const params = new URLSearchParams({
    type: "POST",
    status: "PUBLISHED",
    sort: "publishedAt",
    direction: "desc",
    limit: "10",
  });

  if (query) {
    params.set("q", query);
  }

  const list = await fetchJson(
    `/api/post?${params.toString()}`,
    ContentListSchema,
    signal,
  );

  return list.items
    .filter((row) => row.publicationState === "PUBLISHED")
    .map((row) => ({
      id: row.id,
      label: row.title,
      contentType: "POST" as const,
      detail: [
        row.authorName ?? null,
        row.publishedAt ? formatDate(new Date(row.publishedAt)) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      cover: row.cover ?? null,
      available: true,
    }));
}

/** Published standard or gallery pages, for carousel slides. System pages such as Home are never offered. */
async function searchPublishedPages(
  query: string,
  pageType: "standard" | "gallery",
  signal: AbortSignal,
): Promise<SelectorOption[]> {
  const params = new URLSearchParams({
    pageType,
    status: "PUBLISHED",
    sort: "publishedAt",
    direction: "desc",
    limit: "10",
  });

  if (query) {
    params.set("q", query);
  }

  const list = await fetchJson(
    `/api/pages?${params.toString()}`,
    ContentListSchema,
    signal,
  );

  return list.items
    .filter(
      (row) => row.type === "PAGE" && row.publicationState === "PUBLISHED",
    )
    .map((row) => ({
      id: row.id,
      label: row.title,
      contentType:
        pageType === "gallery" ? ("GALLERY" as const) : ("STANDARD" as const),
      detail: "",
      cover: row.cover ?? null,
      available: true,
    }));
}

/**
 * Carousel candidates: published posts and standard or gallery pages. Each option carries its
 * content type, so the editor can show what a slide is before it is added.
 */
export async function searchCarouselContent(
  query: string,
  signal: AbortSignal,
  formatDate: (value: Date) => string,
): Promise<SelectorOption[]> {
  const [posts, standard, gallery] = await Promise.all([
    searchPublishedStories(query, signal, formatDate),
    searchPublishedPages(query, "standard", signal),
    searchPublishedPages(query, "gallery", signal),
  ]);

  return [...posts, ...standard, ...gallery];
}

export async function searchCategories(
  query: string,
  signal: AbortSignal,
): Promise<SelectorOption[]> {
  const params = new URLSearchParams({ type: "CATEGORY", limit: "20" });

  if (query) {
    params.set("q", query);
  }

  const result = await fetchJson(
    `/api/admin/tags?${params.toString()}`,
    TaxonomyOptionsSchema,
    signal,
  );

  return result.items.map((item) => ({ id: item.id, label: item.name }));
}
