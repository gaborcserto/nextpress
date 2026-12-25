import { notFound, redirect } from "next/navigation";

import { parsePostsPage } from "@/lib/content/post-archive";
import { getPublishedTaxonomyPosts } from "@/lib/content/public-content.server";
import { publicTaxonomyPath } from "@/lib/content/routes";
import { messages } from "@/lib/i18n/messages";
import { localizedHref } from "@/lib/i18n/routing";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { contentMetadata } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

type TaxonomyArchiveProps = {
  type: "CATEGORY" | "TAG";
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

async function readArchive({
  type,
  params,
  searchParams,
}: TaxonomyArchiveProps) {
  const [{ slug }, query, settings] = await Promise.all([
    params,
    searchParams,
    getPublicSiteSettings(),
  ]);

  const page = parsePostsPage(query.page, settings.postsPerPage);

  const batch = await getPublishedTaxonomyPosts(
    type,
    slug,
    settings.postsPerPage,
    (page - 1) * settings.postsPerPage,
  );

  if (!batch) {
    notFound();
  }

  const basePath = publicTaxonomyPath(type, slug);
  const text = messages[await getLocale()];
  const title = `${type === "CATEGORY" ? text["taxonomy.category"] : text["taxonomy.tag"]}: ${batch.taxonomy.name}`;

  const kicker =
    type === "CATEGORY" ? text["taxonomy.category"] : text["taxonomy.tag"];

  return {
    batch,
    page,
    settings,
    basePath,
    title,
    kicker,
    name: batch.taxonomy.name,
  };
}

export async function taxonomyArchiveMetadata(props: TaxonomyArchiveProps) {
  const { title, page, basePath, settings } = await readArchive(props);

  return contentMetadata(
    title,
    page > 1 ? `${basePath}?page=${page}` : basePath,
    undefined,
    await getLocale(),
    { rssFeed: settings.discovery.rssFeed },
  );
}

export async function TaxonomyArchive(props: TaxonomyArchiveProps) {
  const { batch, page, settings, basePath, title, kicker, name } =
    await readArchive(props);

  if (page > 1 && batch.posts.length === 0) {
    redirect(localizedHref(basePath, await getLocale()));
  }

  const { views } = resolveWebsiteAppearance(settings.appearance);
  const { Archive } = views;

  return (
    <Archive
      title={title}
      kicker={kicker}
      name={name}
      basePath={basePath}
      posts={batch.posts}
      page={page}
      hasMore={batch.hasMore}
      total={batch.total}
      postsPerPage={settings.postsPerPage}
      listingMode="PAGINATION"
    />
  );
}
