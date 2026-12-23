import { UiText } from "@/lib/i18n/client";

import styles from "./MinimalHome.module.css";
import { MinimalPostCards } from "./MinimalStory";

import type { HomeProps } from "../types";

// The latest stories as cards, under their own section heading.
export function MinimalHomeLatest({
  posts,
}: {
  posts: HomeProps["homepage"]["latest"];
}) {
  return (
    <section className={styles.section} aria-labelledby="latest-title">
      <h2 id="latest-title" className={styles.sectionHeading}>
        <UiText id="posts.latest" />
      </h2>
      <MinimalPostCards posts={posts} />
    </section>
  );
}
