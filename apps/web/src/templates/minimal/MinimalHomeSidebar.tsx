import { TaxonomyCountLinks } from "@/components/public-content/TaxonomyCountLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";

import type { HomeProps } from "../types";

type Home = NonNullable<HomeProps["homepage"]>;
type Latest = Home["latest"];
type Categories = NonNullable<HomeProps["categoryBatch"]>["categories"];
type Tags = NonNullable<HomeProps["tagBatch"]>["tags"];

// The optional sidebar: about, categories, navigation, tags and the most recent stories.
export function MinimalHomeSidebar({
  description,
  categories,
  sidebarMenu,
  tags,
  latest,
}: {
  description: string | null;
  categories: Categories;
  sidebarMenu: NonNullable<HomeProps["sidebarMenu"]>;
  tags: Tags;
  latest: Latest;
}) {
  return (
    <aside className={styles.sidebar}>
      {description ? (
        <section className={styles.widget} aria-labelledby="about-title">
          <h2 id="about-title" className={styles.widgetTitle}>
            <UiText id="posts.sidebarAbout" />
          </h2>
          <p className={styles.aboutName}>{description}</p>
        </section>
      ) : null}
      <SidebarTaxonomies categories={categories} tags={tags} />
      {sidebarMenu.length > 0 ? (
        <UiNav label="accessibility.sidebarNavigation">
          <SidebarMenu items={sidebarMenu} />
        </UiNav>
      ) : null}
      {latest.length > 0 ? <SidebarRecent latest={latest} /> : null}
    </aside>
  );
}

function SidebarTaxonomies({
  categories,
  tags,
}: {
  categories: Categories;
  tags: Tags;
}) {
  return (
    <>
      {categories.length > 0 ? (
        <section
          className={styles.widget}
          aria-labelledby="home-categories-title"
        >
          <h2 id="home-categories-title" className={styles.widgetTitle}>
            <UiText id="taxonomy.categories" />
          </h2>
          <TaxonomyCountLinks
            className={styles.categories}
            items={categories}
          />
        </section>
      ) : null}
      {tags.length > 0 ? (
        <section
          className={`${styles.widget} ${styles.tagWidget}`}
          aria-labelledby="home-tags-title"
        >
          <h2 id="home-tags-title" className={styles.widgetTitle}>
            <UiText id="taxonomy.tags" />
          </h2>
          <TaxonomyCountLinks
            className={styles.categories}
            items={tags}
            showCounts={false}
          />
        </section>
      ) : null}
    </>
  );
}

function SidebarRecent({ latest }: { latest: Latest }) {
  return (
    <section className={styles.widget} aria-labelledby="recent-title">
      <h2 id="recent-title" className={styles.widgetTitle}>
        <UiText id="posts.recent" />
      </h2>
      <ul className={styles.recent}>
        {latest.slice(0, 3).map((post) => (
          <li key={post.slug}>
            <Link href={publicContentPath("POST", post.slug)}>
              <span>{post.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
