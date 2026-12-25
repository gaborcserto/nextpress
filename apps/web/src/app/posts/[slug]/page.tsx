import { notFound } from "next/navigation";

import { PageDocument } from "@/components/PageDocument";
import { ContentMediaProvider } from "@/components/public-content/ContentMediaImage";
import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import {
  getPublishedPost,
  getPublishedPostNeighbours,
  getPublishedPosts,
} from "@/lib/content/public-content.server";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { contentMetadata } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import type { Metadata } from "next";

type PostPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);

  return post
    ? contentMetadata(
        post.title,
        `/posts/${post.slug}`,
        post.summary,
        await getLocale(),
        { rssFeed: (await getPublicSiteSettings()).discovery.rssFeed },
      )
    : {};
}

export default async function PostPage({ params }: PostPageProps) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);

  if (!post) {
    notFound();
  }

  const [settings, additional, neighbours] = await Promise.all([
    getPublicSiteSettings(),
    getPublishedPosts({ limit: 5 }),
    getPublishedPostNeighbours(post.slug),
  ]);

  const appearance = resolveWebsiteAppearance(settings.appearance);
  const { Post } = appearance.views;

  return (
    <PublicWebsiteShell>
      <ContentMediaProvider media={post.contentMedia}>
        <Post
          content={post}
          additionalPosts={additional.posts}
          neighbours={neighbours}
        >
          {post.pageDocument && (
            <PageDocument
              document={post.pageDocument}
              gifMediaIds={post.gifMediaIds}
            />
          )}
        </Post>
      </ContentMediaProvider>
    </PublicWebsiteShell>
  );
}
