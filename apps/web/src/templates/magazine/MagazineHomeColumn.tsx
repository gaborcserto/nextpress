import { publicTaxonomyPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiText } from "@/lib/i18n/client";

import styles from "./MagazineHome.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { HomeProps } from "../types";

// The main column: the latest stories, then one section per category, or the empty message.
export function MagazineHomeColumn({
  homepage,
  hasStories,
}: {
  homepage: HomeProps["homepage"];
  hasStories: boolean;
}) {
  return (
    <div className={styles.column}>
      {homepage.latest.length > 0 ? (
        <section className={styles.section} aria-labelledby="latest-title">
          <div className={styles.sectionHead}>
            <h2 id="latest-title" className={styles.sectionTitle}>
              <UiText id="posts.latest" />
            </h2>
          </div>
          <MagazinePostCards posts={homepage.latest} />
        </section>
      ) : null}
      {homepage.categories.map(({ taxonomy, posts }) => (
        <section
          key={taxonomy.slug}
          className={styles.section}
          aria-labelledby={`category-${taxonomy.slug}-title`}
        >
          <div className={styles.sectionHead}>
            <h2
              id={`category-${taxonomy.slug}-title`}
              className={styles.sectionTitle}
            >
              {taxonomy.name}
            </h2>
            <Link
              className={styles.sectionLink}
              href={publicTaxonomyPath("CATEGORY", taxonomy.slug)}
            >
              <UiText id="home.categoryViewAll" /> {taxonomy.name} →
            </Link>
          </div>
          <MagazinePostCards posts={posts} />
        </section>
      ))}
      {!hasStories ? (
        <p className={styles.empty}>
          <UiText id="posts.empty" />
        </p>
      ) : null}
    </div>
  );
}
