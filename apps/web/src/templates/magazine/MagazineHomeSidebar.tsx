import { TaxonomyCountLinks } from "@/components/public-content/TaxonomyCountLinks";
import { SidebarMenu } from "@/components/public-shell/SidebarMenu";
import { publicContentPath } from "@/lib/content/routes";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MagazineHome.module.css";

import type { HomeProps } from "../types";

// The optional sidebar: navigation, categories, tags and the most recent stories.
function SidebarTaxonomies({
  categories,
  tags,
}: {
  categories: NonNullable<HomeProps["categoryBatch"]>["categories"];
  tags: NonNullable<HomeProps["tagBatch"]>["tags"];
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
          <TaxonomyCountLinks items={categories} />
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
          <TaxonomyCountLinks items={tags} showCounts={false} />
        </section>
      ) : null}
    </>
  );
}

export function MagazineHomeSidebar({
  homepage,
  sidebarMenu,
  categories,
  tags,
}: {
  homepage: HomeProps["homepage"];
  sidebarMenu: NonNullable<HomeProps["sidebarMenu"]>;
  categories: NonNullable<HomeProps["categoryBatch"]>["categories"];
  tags: NonNullable<HomeProps["tagBatch"]>["tags"];
}) {
  return (
    <aside className={styles.sidebar}>
      {sidebarMenu.length > 0 ? (
        <UiNav label="accessibility.sidebarNavigation">
          <SidebarMenu items={sidebarMenu} />
        </UiNav>
      ) : null}
      <SidebarTaxonomies categories={categories} tags={tags} />
      {homepage.latest.length > 0 ? (
        <section className={styles.widget} aria-labelledby="recent-title">
          <h2 id="recent-title" className={styles.widgetTitle}>
            <UiText id="posts.recent" />
          </h2>
          <ul className={styles.recent}>
            {homepage.latest.slice(0, 4).map((post) => (
              <li key={post.slug}>
                <Link href={publicContentPath("POST", post.slug)}>
                  {post.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}
