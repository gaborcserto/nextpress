import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { UiText } from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";
import { MinimalPostNeighbours } from "./MinimalPostNeighbours";

import type { PostProps } from "../types";

// What follows the text: the classifications, the author, and the links to adjacent stories.
export function MinimalPostEnd({
  post,
  neighbours,
}: Pick<PostProps, "neighbours"> & { post: PostProps["content"] }) {
  return (
    <>
      <footer className={styles.footer}>
        <PostTaxonomies taxonomies={post.taxonomies} />
      </footer>
      {post.author ? (
        <section className={styles.author} aria-labelledby="reader-author">
          <p id="reader-author" className={styles.authorLabel}>
            <UiText id="reader.writtenBy" />
          </p>
          <p className={styles.authorName}>{post.author.name}</p>
        </section>
      ) : null}
      {neighbours?.newer || neighbours?.older ? (
        <MinimalPostNeighbours neighbours={neighbours} />
      ) : null}
    </>
  );
}
