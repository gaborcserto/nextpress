import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";

import { useDraftHomepage } from "@/features/homepage/useDraftHomepage";
import { useHomepageSources } from "@/features/homepage/useHomepageSources";
import { useWebsiteTemplate } from "@/features/homepage/useWebsiteTemplate";

import type { PageFormValues } from "@/features/content/editor/contracts";

/**
 * Home page data: the draft composition for the live preview, the website template and the
 * sources that feed the composition picker. Other page types skip the homepage queries.
 */
export function usePageHomepage(form: PageFormValues, isHomePage: boolean) {
  const homepageDraft = useDraftHomepage(
    isHomePage ? (form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS) : null,
  );
  const website = useWebsiteTemplate(isHomePage);
  const sources = useHomepageSources(
    form.homepageReferences ?? { posts: [], categories: [] },
  );

  return { homepageDraft, website, sources };
}
