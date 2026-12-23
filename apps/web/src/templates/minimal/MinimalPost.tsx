import { pageMediaIds } from "@nextpress/shared/page-document";

import { PostCover } from "@/components/public-content/PostCover";
import { ReaderClose } from "@/components/public-content/ReaderClose/ReaderClose";
import { RichContent } from "@/components/RichContent";
import { articleOutline } from "@/lib/content/article-outline";
import { UiText } from "@/lib/i18n/client";

import styles from "./MinimalArticle.module.css";
import { MinimalPostAside } from "./MinimalPostAside";
import { MinimalPostEnd } from "./MinimalPostEnd";
import { MinimalPostHeader } from "./MinimalPostHeader";

import type { PostProps } from "../types";

/**
 * The article opens as a reader panel on its own route: details and contents beside the text, as
 * in the Minimal reference. Previous and next stories replace the list of more articles.
 */
export function MinimalPost({
  content: post,
  children,
  neighbours,
}: PostProps) {
  const coverAlreadyAuthored =
    post.pageDocument &&
    pageMediaIds(post.pageDocument).some(
      (id) => post.cover?.url === `/media/${id}`,
    );

  const category = post.taxonomies.find(({ type }) => type === "CATEGORY");
  const outline = articleOutline(post.content);

  return (
    <div className={styles.wrap}>
      <article className={styles.article} data-reader-panel>
        <ReaderClose href="/posts" className={styles.close}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          <span className="visually-hidden">
            <UiText id="reader.close" />
          </span>
        </ReaderClose>
        <div className={styles.grid}>
          <MinimalPostAside post={post} outline={outline} category={category} />
          <div className={styles.copy}>
            <MinimalPostHeader post={post} category={category} />
            {coverAlreadyAuthored ? null : (
              <PostCover
                cover={post.cover}
                title={post.title}
                eager
                className={styles.cover}
              />
            )}
            <RichContent
              content={post.content}
              className={styles.prose}
              headingIds={outline.headingIds}
            />
            {children}
            <MinimalPostEnd post={post} neighbours={neighbours} />
          </div>
        </div>
      </article>
    </div>
  );
}
