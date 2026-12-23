import { pageMediaIds } from "@nextpress/shared/page-document";

import { PostCover } from "@/components/public-content/PostCover";
import { PostTaxonomies } from "@/components/public-content/PostTaxonomies";
import { RichContent } from "@/components/RichContent";
import { articleOutline } from "@/lib/content/article-outline";
import { selectMoreArticles } from "@/lib/content/more-articles";
import { LocaleLink as Link, UiNav, UiText } from "@/lib/i18n/client";

import styles from "./MagazineArticle.module.css";
import { MagazineMoreStories } from "./MagazineMoreStories";
import { MagazinePostHeader } from "./MagazinePostHeader";

import type { PostProps } from "../types";

// A single story: a back link, the article masthead, the cover and body, and related stories.
export function MagazinePost({
  content: post,
  children,
  additionalPosts = [],
}: PostProps) {
  const coverAlreadyAuthored =
    post.pageDocument &&
    pageMediaIds(post.pageDocument).some(
      (id) => post.cover?.url === `/media/${id}`,
    );

  const more = selectMoreArticles(post.slug, additionalPosts);
  const minutes = articleOutline(post.content).minutes;

  return (
    <div className={styles.wrap}>
      <UiNav label="accessibility.postNavigation">
        <Link className={styles.back} href="/posts">
          ← <UiText id="post.backToStories" />
        </Link>
      </UiNav>
      <article className={styles.article}>
        <MagazinePostHeader post={post} minutes={minutes} />
        {coverAlreadyAuthored ? null : (
          <PostCover
            cover={post.cover}
            title={post.title}
            eager
            className={styles.cover}
          />
        )}
        <RichContent content={post.content} className={styles.prose} />
        {children}
        <footer className={styles.footer}>
          <PostTaxonomies taxonomies={post.taxonomies} />
        </footer>
        {more.length > 0 ? <MagazineMoreStories posts={more} /> : null}
      </article>
    </div>
  );
}
