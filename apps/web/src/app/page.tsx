import { PageDocument } from "@/components/PageDocument";
import { ContentMediaProvider } from "@/components/public-content/ContentMediaImage";
import { HomeEditorialContent } from "@/components/public-content/HomeEditorialContent";
import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import { getNavigationForShell } from "@/components/public-shell/PublicWebsiteShell/public-navigation.server";
import {
  getPublishedHome,
  getPublishedPosts,
  getPublishedTags,
} from "@/lib/content/public-content.server";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { contentMetadata } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

export async function generateMetadata() {
  const home = await getPublishedHome();

  if (home) {
    return contentMetadata(home.title, "/", home.summary, await getLocale());
  }

  const settings = await getPublicSiteSettings();

  return contentMetadata(
    settings.siteName,
    "/",
    settings.siteDescription,
    await getLocale(),
  );
}

export default async function Home() {
  const [settings, home] = await Promise.all([
    getPublicSiteSettings(),
    getPublishedHome(),
  ]);

  const [latest, tagBatch, navigation] = await Promise.all([
    getPublishedPosts({ limit: 5 }),
    getPublishedTags({ limit: 12 }),
    getNavigationForShell(),
  ]);

  const appearance = resolveWebsiteAppearance(settings.appearance);
  const { Home } = appearance.views;

  return (
    <PublicWebsiteShell>
      <ContentMediaProvider media={home?.contentMedia}>
        <Home
          siteName={settings.siteName}
          siteDescription={settings.siteDescription}
          posts={latest.posts}
          tagBatch={tagBatch}
          settings={appearance.settings}
          sidebarMenu={navigation.sidebar}
        >
          {home && (
            <>
              <HomeEditorialContent content={home.content} />
              {home.pageDocument && home.pageDocument.blocks.length > 0 && (
                <PageDocument
                  document={home.pageDocument}
                  gifMediaIds={home.gifMediaIds}
                />
              )}
            </>
          )}
        </Home>
      </ContentMediaProvider>
    </PublicWebsiteShell>
  );
}
