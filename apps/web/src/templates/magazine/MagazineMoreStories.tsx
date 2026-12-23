import { UiText } from "@/lib/i18n/client";

import styles from "./MagazineArticle.module.css";
import { MagazinePostCards } from "./MagazineStory";

import type { ComponentProps } from "react";

// Related stories closing the article, under their own heading.
export function MagazineMoreStories({
  posts,
}: {
  posts: ComponentProps<typeof MagazinePostCards>["posts"];
}) {
  return (
    <section className={styles.more} aria-labelledby="more-articles-title">
      <h2 id="more-articles-title" className={styles.moreHeading}>
        <UiText id="posts.relatedStories" />
      </h2>
      <MagazinePostCards posts={posts} />
    </section>
  );
}
