import { redirect } from "next/navigation";

import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import { parsePostsPage } from "@/lib/content/post-archive";
import { getPagePosts } from "@/lib/content/public-content.server";
import { messages } from "@/lib/i18n/messages";
import { localizedHref } from "@/lib/i18n/routing";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { contentMetadata } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import type { Metadata } from "next";

export async function generateMetadata({
  searchParams,
}: PostsPageProps): Promise<Metadata> {
  const [query, settings, locale] = await Promise.all([
    searchParams,
    getPublicSiteSettings(),
    getLocale(),
  ]);

  const page = parsePostsPage(query.page, settings.postsPerPage);

  return contentMetadata(
    messages[locale]["navigation.posts"],
    page > 1 ? `/posts?page=${page}` : "/posts",
    undefined,
    locale,
    { rssFeed: settings.discovery.rssFeed },
  );
}

type PostsPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function PostsPage({ searchParams }: PostsPageProps) {
  const { page: pageParam } = await searchParams;
  const settings = await getPublicSiteSettings();
  const page = parsePostsPage(pageParam, settings.postsPerPage);

  // /posts is the built-in archive. Configured Posts list pages have their own URL and never change it.
  const batch = await getPagePosts(
    {},
    settings.postsPerPage,
    (page - 1) * settings.postsPerPage,
  );

  const { posts, hasMore, total } = batch ?? {
    posts: [],
    hasMore: false,
    total: 0,
  };

  if (page > 1 && posts.length === 0) {
    redirect(localizedHref("/posts", await getLocale()));
  }

  const appearance = resolveWebsiteAppearance(settings.appearance);
  const { Archive } = appearance.views;

  return (
    <PublicWebsiteShell>
      <Archive
        posts={posts}
        page={page}
        hasMore={hasMore}
        total={total}
        postsPerPage={settings.postsPerPage}
        listingMode={settings.postListingMode}
      />
    </PublicWebsiteShell>
  );
}
