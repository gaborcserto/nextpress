import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";

import { useDraftHomepage } from "./useDraftHomepage";
import { useHomepageSources } from "./useHomepageSources";
import { useWebsiteTemplate } from "./useWebsiteTemplate";

import type { PageFormValues } from "@/features/content/editor/contracts";

/**
 * Data the Homepage editor needs beyond its form: the draft composition for Live Preview, the
 * website template that scopes the section controls, and the sources that feed the pickers.
 */
export function useHomepageEditorData(form: PageFormValues) {
  const homepageDraft = useDraftHomepage(
    form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS,
  );
  const website = useWebsiteTemplate();
  // The draft's labels follow the composition being edited; the saved labels cover the first render.
  const references =
    homepageDraft?.references ?? form.homepageReferences ?? NO_REFERENCES;
  const sources = useHomepageSources(references);

  return { homepageDraft, website, sources, references };
}

const NO_REFERENCES = { posts: [], categories: [], basePage: null };
