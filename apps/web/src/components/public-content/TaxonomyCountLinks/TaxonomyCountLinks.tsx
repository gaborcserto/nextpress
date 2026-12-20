import { publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link, StoryCount } from "@/lib/i18n/client";

import linkStyles from "../TaxonomyLink.module.css";

type CountedTaxonomy = {
  type: "TAG" | "CATEGORY";
  slug: string;
  name: string;
  postCount: number;
};

/**
 * Category or tag definitions from the authoritative public directory. Counts are the number of
 * publicly visible stories, so they match the archive each link opens.
 */
export function TaxonomyCountLinks({
  items,
  className,
  showCounts = true,
}: {
  items: readonly CountedTaxonomy[];
  className?: string;
  /** Tag lists show names only; the counts remain in the API and Admin. */
  showCounts?: boolean;
}) {
  return (
    <ul className={className}>
      {items.map(({ type, slug, name, postCount }) => (
        <li key={`${type}:${slug}`}>
          <Link
            className={linkStyles.link}
            href={publicTaxonomyPath(type, slug)}
          >
            {name}
            {showCounts ? (
              <>
                {/* The number is shown; the full singular or plural label is read by assistive technology. */}
                <span className={linkStyles.count} aria-hidden="true">
                  {postCount}
                </span>{" "}
                <span className="visually-hidden">
                  <StoryCount count={postCount} />
                </span>
              </>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
