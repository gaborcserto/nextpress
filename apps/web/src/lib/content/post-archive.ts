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

/**
 * The exact number of stories when this is the last page: earlier pages are full, so the total is
 * known. While more pages exist the total is not known, and no count is shown.
 */
export function knownArchiveTotal({
  page,
  hasMore,
  postsPerPage,
  count,
}: {
  page: number;
  hasMore: boolean;
  postsPerPage: number;
  count: number;
}): number | null {
  return hasMore ? null : (page - 1) * postsPerPage + count;
}
