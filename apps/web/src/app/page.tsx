import { PageDocument } from "@/components/PageDocument";
import { ContentMediaProvider } from "@/components/public-content/ContentMediaImage";
import { HomeEditorialContent } from "@/components/public-content/HomeEditorialContent";
import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import { getNavigationForShell } from "@/components/public-shell/PublicWebsiteShell/public-navigation.server";
import {
  getPublishedCategories,
  getPublishedHome,
  getPublishedHomepage,
  getPublishedPage,
  getPublishedTags,
} from "@/lib/content/public-content.server";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { contentMetadata } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const home = await getPublishedHome();
  const settings = await getPublicSiteSettings();
  const options = { rssFeed: settings.discovery.rssFeed };

  if (home) {
    return contentMetadata(
      home.title,
      "/",
      home.summary,
      await getLocale(),
      options,
    );
  }

  return contentMetadata(
    settings.siteName,
    "/",
    settings.siteDescription,
    await getLocale(),
    options,
  );
}

export default async function Home() {
  const settings = await getPublicSiteSettings();
  const appearance = resolveWebsiteAppearance(settings.appearance);

  const [homepage, tagBatch, categoryBatch, navigation] = await Promise.all([
    getPublishedHomepage(appearance.websiteTemplate),
    getPublishedTags({ limit: 12 }),
    getPublishedCategories({ limit: 12 }),
    getNavigationForShell(),
  ]);

  // The base content is the selected page's body; with latest stories as the base there is no body.
  const basePage = homepage.basePage
    ? await getPublishedPage(homepage.basePage.slug)
    : null;

  const { Home } = appearance.views;

  return (
    <PublicWebsiteShell>
      <ContentMediaProvider media={basePage?.contentMedia}>
        <Home
          siteName={settings.siteName}
          siteDescription={settings.siteDescription}
          homepage={homepage}
          tagBatch={tagBatch}
          categoryBatch={categoryBatch}
          settings={appearance.settings}
          sidebarMenu={navigation.sidebar}
        >
          {basePage && (
            <>
              <HomeEditorialContent content={basePage.content} />
              {basePage.pageDocument &&
                basePage.pageDocument.blocks.length > 0 && (
                  <PageDocument
                    document={basePage.pageDocument}
                    gifMediaIds={basePage.gifMediaIds}
                  />
                )}
            </>
          )}
        </Home>
      </ContentMediaProvider>
    </PublicWebsiteShell>
  );
}
