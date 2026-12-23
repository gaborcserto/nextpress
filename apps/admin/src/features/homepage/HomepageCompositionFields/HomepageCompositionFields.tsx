import { type HomepageSettings } from "@nextpress/shared/homepage-settings";

import { isCarouselShown } from "./homepage-composition";
import { HomepageCarouselSection } from "./HomepageCarouselSection";
import { HomepageFeaturedSection } from "./HomepageFeaturedSection";

import type { HomepageSources } from "../useHomepageSources";
import type { WebsiteTemplateState } from "../useWebsiteTemplate";

type HomepageCompositionFieldsProps = {
  value: HomepageSettings;
  sources: HomepageSources;
  website: WebsiteTemplateState;
  onChangeAction: (next: HomepageSettings) => void;
  disabled?: boolean;
};

/**
 * Editorial content panels of the Home page, placed in the main column after Document details. Only
 * enabled sections render here; their switches and settings, including the Category sections and
 * Headlines ticker pickers, live in the sidebar. A switched-off section keeps its selection, order
 * and limits in the form.
 */
export function HomepageCompositionFields({
  value,
  sources,
  website,
  onChangeAction,
  disabled = false,
}: HomepageCompositionFieldsProps) {
  const patch = (update: Partial<HomepageSettings>) =>
    onChangeAction({ ...value, ...update });
  const sectionProps = { value, sources, disabled, patch };

  return (
    <>
      {isCarouselShown(value, website) && (
        <HomepageCarouselSection {...sectionProps} />
      )}
      {value.featured.enabled && (
        <HomepageFeaturedSection {...sectionProps} website={website} />
      )}
    </>
  );
}
