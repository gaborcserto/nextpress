import type { PublicPostSummary } from "./public-content.server";

const MORE_ARTICLES_LIMIT = 4;

/** Related articles for the end of a post: newest first, without the current post. */
export function selectMoreArticles(
  postSlug: string,
  additionalPosts: PublicPostSummary[],
) {
  return [
    ...new Map(
      additionalPosts
        .filter(({ slug }) => slug !== postSlug)
        .map((article) => [article.slug, article]),
    ).values(),
  ]
    .sort(
      (left, right) =>
        Date.parse(right.publishedAt) - Date.parse(left.publishedAt) ||
        left.slug.localeCompare(right.slug, "en"),
    )
    .slice(0, MORE_ARTICLES_LIMIT);
}
