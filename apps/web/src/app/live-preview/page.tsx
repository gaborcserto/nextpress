import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";
import {
  getPublishedCategories,
  getPublishedHomepage,
  getPublishedTags,
} from "@/lib/content/public-content.server";
import { previewAdminOrigin } from "@/lib/security/headers";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";

import { Preview } from "./Preview";

import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PreviewPage() {
  const settings = await getPublicSiteSettings();
  const appearance = resolveWebsiteAppearance(settings.appearance);

  const [homepage, tagBatch, categoryBatch] = await Promise.all([
    getPublishedHomepage(appearance.websiteTemplate),
    getPublishedTags({ limit: 12 }),
    getPublishedCategories({ limit: 12 }),
  ]);

  return (
    <PublicWebsiteShell>
      <Preview
        adminOrigin={previewAdminOrigin()}
        appearance={{
          websiteTemplate: appearance.websiteTemplate,
          settings: appearance.settings,
          postsPerPage: settings.postsPerPage,
          listingMode: settings.postListingMode,
          siteName: settings.siteName,
          siteDescription: settings.siteDescription,
          homepage,
          tagBatch,
          categoryBatch,
        }}
      />
    </PublicWebsiteShell>
  );
}
