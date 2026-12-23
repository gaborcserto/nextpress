import { type HomepageSettings } from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { ExpandablePanel, ToggleRow } from "@/ui/primitives";

import {
  activeTemplate,
  isCarouselShown,
  isSectionSupported,
} from "./homepage-composition";
import {
  HomepageCategoriesToggle,
  HomepageLatestToggle,
  HomepageTickerToggle,
} from "./HomepageSidebarSections";

import type { HomepageSources } from "../useHomepageSources";
import type { WebsiteTemplateState } from "../useWebsiteTemplate";

type HomepageSidebarFieldsProps = {
  value: HomepageSettings;
  sources: HomepageSources;
  website: WebsiteTemplateState;
  onChangeAction: (next: HomepageSettings) => void;
  disabled?: boolean;
};

/**
 * The single place that shows or hides homepage sections, and the Category sections and Headlines
 * ticker pickers. Each picker sits directly under its switch and appears only while that section is
 * enabled. Switching a section off keeps its values; collapsing this panel changes nothing.
 */
export function HomepageSidebarFields({
  value,
  sources,
  website,
  onChangeAction,
  disabled = false,
}: HomepageSidebarFieldsProps) {
  const translate = useTranslations();

  const patch = (update: Partial<HomepageSettings>) =>
    onChangeAction({ ...value, ...update });
  const sectionProps = { value, sources, disabled, patch };

  return (
    <ExpandablePanel title={translate("homepage.sections.title")} defaultOpen>
      <fieldset
        disabled={disabled}
        className="grid min-w-0 divide-y divide-(--admin-border-subtle)"
      >
        <CarouselToggle
          website={website}
          value={value}
          disabled={disabled}
          patch={patch}
        />
        <ToggleRow
          id="homepage-featured-enabled"
          label={translate("homepage.featured.title")}
          checked={value.featured.enabled}
          className="py-3"
          onChangeAction={(enabled) =>
            patch({ featured: { ...value.featured, enabled } })
          }
        />
        <HomepageLatestToggle {...sectionProps} />
        {isSectionSupported("categories", website) && (
          <HomepageCategoriesToggle {...sectionProps} />
        )}
        {isSectionSupported("ticker", website) && (
          <HomepageTickerToggle {...sectionProps} />
        )}
      </fieldset>
    </ExpandablePanel>
  );
}

/**
 * The carousel switch changes only the public template in use, so the other template keeps its
 * preference.
 */
function CarouselToggle({
  website,
  value,
  disabled,
  patch,
}: {
  website: WebsiteTemplateState;
  value: HomepageSettings;
  disabled: boolean;
  patch: (update: Partial<HomepageSettings>) => void;
}) {
  const translate = useTranslations();
  const template = activeTemplate(website);
  let note: string | undefined;

  if (website.status === "error") {
    note = translate("homepage.carousel.templateUnavailable");
  } else if (template !== null) {
    note = translate("homepage.carousel.scope", {
      template: translate(`settings.catalog.${template}`),
    });
  }

  function setCarousel(on: boolean) {
    if (template === null) {
      return;
    }

    patch({
      carousel: {
        ...value.carousel,
        enabled: on || value.carousel.enabled,
        visibleOn: { ...value.carousel.visibleOn, [template]: on },
      },
    });
  }

  return (
    <ToggleRow
      id="homepage-carousel-enabled"
      label={translate("homepage.carousel.title")}
      note={note}
      checked={isCarouselShown(value, website)}
      disabled={disabled || template === null}
      className="py-3"
      onChangeAction={setCarousel}
    />
  );
}
