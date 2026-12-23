import { LocaleLink as Link, UiText } from "@/lib/i18n/client";

import styles from "./MagazineHome.module.css";
import { MagazineFeatureItem, MagazineLead } from "./MagazineStory";

import type { HomeProps } from "../types";

type Lead = HomeProps["homepage"]["featured"][number];

// The featured group: the lead story beside a stack of up to three more, arranged by the layout.
export function MagazineFeatured({
  lead,
  stack,
  layout,
  divided,
  followed,
}: {
  lead: Lead;
  stack: Lead[];
  layout: HomeProps["homepage"]["featuredLayout"];
  divided: boolean;
  followed: boolean;
}) {
  return (
    <section
      className={[
        styles.featured,
        divided ? styles.divided : "",
        followed ? styles.followed : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-labelledby="featured-title"
    >
      <div className={styles.sectionHead}>
        <h2 id="featured-title" className={styles.sectionTitle}>
          <UiText id="posts.featuredStories" />
        </h2>
        <Link className={styles.sectionLink} href="/posts">
          <UiText id="posts.all" /> →
        </Link>
      </div>
      <div className={styles.featureGrid} data-layout={layout}>
        <MagazineLead post={lead} />
        {stack.length > 0 ? (
          <div className={styles.stack}>
            {stack.map((post) => (
              <MagazineFeatureItem key={post.slug} post={post} />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
