import { PageDocument } from "@/components/PageDocument";
import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import { ContentMediaProvider } from "./ContentMediaImage";
import { MediaGallery } from "./MediaGallery";

import type { PublicPublishedPage } from "@/lib/content/public-content.server";
import type { PublicSiteSettings } from "@/lib/settings/public-site-settings.server";

export function PublishedPage({
  page,
  settings,
}: {
  page: PublicPublishedPage;
  settings: PublicSiteSettings;
}) {
  const { Page } = resolveWebsiteAppearance(settings.appearance).views;

  return (
    <PublicWebsiteShell>
      <ContentMediaProvider media={page.contentMedia}>
        <Page content={page}>
          {page.pageDocument && (
            <PageDocument
              document={page.pageDocument}
              gifMediaIds={page.gifMediaIds}
            />
          )}
          {page.pageType === "gallery" && (
            <MediaGallery images={page.gallery} lightbox />
          )}
        </Page>
      </ContentMediaProvider>
    </PublicWebsiteShell>
  );
}
