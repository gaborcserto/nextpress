// Matches the API pagination bound; an unbounded URL value is never forwarded.
const MAX_PAGE = 10_000;

export const defaultFilterKeys = [
  "q",
  "status",
  "sort",
  "direction",
  "pageType",
  "tag",
  "category",
  "authorId",
] as const;

// Accepts one canonical positive integer page; anything else falls back to page 1.
export function readPageParam(values: string[]) {
  const raw = values[0];
  const parsed = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;
  const valid =
    values.length === 1 &&
    Number.isSafeInteger(parsed) &&
    parsed >= 1 &&
    parsed <= MAX_PAGE;

  return { raw, valid, page: valid ? parsed : 1 };
}

// The URL for another page; page 1 is the bare path so the first page has one canonical address.
export function pageHref(pathname: string, query: string, nextPage: number) {
  const next = new URLSearchParams(query);
  next.delete("page");

  if (nextPage > 1) {
    next.set("page", String(nextPage));
  }

  const search = next.toString();

  return pathname + (search ? `?${search}` : "");
}

// The request sent to the API: defaults, then the filters present in the URL replace them.
export function requestParams(
  page: number,
  params: URLSearchParams,
  filterKeys: readonly string[],
  defaults: Record<string, string> | undefined,
) {
  const request = new URLSearchParams({ page: String(page), ...defaults });

  for (const key of filterKeys) {
    const selected = params.getAll(key);

    if (selected.length) {
      request.delete(key);
    }

    for (const value of selected) {
      request.append(key, value);
    }
  }

  return request;
}

// The address for submitted filters, or null when they do not change the URL.
export function filterHref(
  pathname: string,
  query: string,
  filters: FormData,
  filterKeys: readonly string[],
) {
  const next = new URLSearchParams(query);

  for (const key of filterKeys) {
    if ((key === "sort" || key === "direction") && !filters.has(key)) {
      continue;
    }

    next.delete(key);
    const value = filters.get(key);

    if (typeof value === "string" && value.trim()) {
      next.set(key, value.trim());
    }
  }

  const current = new URLSearchParams(query);
  const updated = new URLSearchParams(next);
  updated.sort();
  current.sort();

  if (updated.toString() === current.toString()) {
    return null;
  }

  next.delete("page");
  const search = next.toString();

  return pathname + (search ? "?" + search : "");
}

// Tags and other taxonomies sort by name ascending by default; content sorts by recency.
export function sortHref({
  pathname,
  query,
  params,
  endpoint,
  column,
}: {
  pathname: string;
  query: string;
  params: URLSearchParams;
  endpoint: string;
  column: string;
}) {
  const isTaxonomy = endpoint.includes("/tags");
  const currentSort = params.get("sort") ?? (isTaxonomy ? "name" : "updatedAt");
  const currentDirection =
    params.get("direction") ?? (isTaxonomy ? "asc" : "desc");
  const next = new URLSearchParams(query);
  next.set("sort", column);
  next.set(
    "direction",
    currentSort === column && currentDirection === "asc" ? "desc" : "asc",
  );
  next.delete("page");

  return pathname + "?" + next.toString();
}

// Choosing a field from the mobile control sorts by it and keeps the rest of the query.
export function sortFieldHref(pathname: string, query: string, column: string) {
  const next = new URLSearchParams(query);
  next.set("sort", column);
  next.delete("page");

  return pathname + "?" + next.toString();
}

// Where the loaded list stands against the requested page. A page past the last one is corrected
// once the metadata is known; with no usable metadata the requested page is kept.
export function listPosition<T extends { pages: number }>({
  data,
  error,
  cached,
  loading,
  page,
}: {
  data: T | undefined;
  error: unknown;
  cached: boolean;
  loading: boolean;
  page: number;
}) {
  const metadata = loading || (error && !cached) ? undefined : data;
  const lastPage = metadata
    ? Math.max(1, Math.min(metadata.pages, MAX_PAGE))
    : page;

  return {
    metadata,
    lastPage,
    correcting: Boolean(metadata && page > lastPage),
  };
}
