import {
  DEFAULT_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  normalizePostsPerPage,
} from "@nextpress/shared";

export const POSTS_PER_PAGE = DEFAULT_POSTS_PER_PAGE;

export function getMaxPostsPage(postsPerPage = POSTS_PER_PAGE): number {
  return Math.floor(MAX_POSTS_OFFSET / normalizePostsPerPage(postsPerPage)) + 1;
}

export function parsePostsPage(
  value: string | string[] | undefined,
  postsPerPage = POSTS_PER_PAGE,
): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    return 1;
  }

  const page = Number(value);

  return Number.isSafeInteger(page) &&
    page > 0 &&
    page <= getMaxPostsPage(postsPerPage)
    ? page
    : 1;
}

/** Pages needed for an exact total from the API; zero when there are no stories. */
export function archivePageCount(total: number, postsPerPage: number): number {
  const perPage = normalizePostsPerPage(postsPerPage);

  return total > 0
    ? Math.min(Math.ceil(total / perPage), getMaxPostsPage(perPage))
    : 0;
}

/**
 * Numbered pagination items: the first and last page, the pages around the current one, and a
 * gap wherever pages are skipped. Near either end the window keeps a few pages for context.
 */
export function archivePageItems(
  current: number,
  last: number,
): Array<number | "gap"> {
  const pages = new Set<number>([1, last]);

  for (let page = current - 1; page <= current + 1; page += 1) {
    pages.add(page);
  }

  if (current <= 3) {
    [2, 3, 4].forEach((page) => pages.add(page));
  }

  if (current >= last - 2) {
    [last - 3, last - 2, last - 1].forEach((page) => pages.add(page));
  }

  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= last)
    .sort((left, right) => left - right);

  return sorted.flatMap((page, index) => {
    const previous = sorted[index - 1];

    return previous !== undefined && page - previous > 1
      ? ["gap" as const, page]
      : [page];
  });
}
