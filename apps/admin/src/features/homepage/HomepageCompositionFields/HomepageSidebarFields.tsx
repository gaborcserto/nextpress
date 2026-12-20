"use client";

import {
  HOMEPAGE_LIMITS,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { ExpandablePanel, Input, ToggleRow } from "@/ui/primitives";

import {
  activeTemplate,
  clamp,
  isCarouselShown,
  isSectionSupported,
} from "./homepage-composition";
import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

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
  const template = activeTemplate(website);

  const patch = (update: Partial<HomepageSettings>) =>
    onChangeAction({ ...value, ...update });

  // The carousel switch changes only the public template in use, so the other template keeps its preference.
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

  let carouselNote: string | undefined;

  if (website.status === "error") {
    carouselNote = translate("homepage.carousel.templateUnavailable");
  } else if (template !== null) {
    carouselNote = translate("homepage.carousel.scope", {
      template: translate(`settings.catalog.${template}`),
    });
  }

  return (
    <ExpandablePanel title={translate("homepage.sections.title")} defaultOpen>
      <fieldset
        disabled={disabled}
        className="grid min-w-0 divide-y divide-(--admin-border-subtle)"
      >
        <ToggleRow
          id="homepage-carousel-enabled"
          label={translate("homepage.carousel.title")}
          note={carouselNote}
          checked={isCarouselShown(value, website)}
          disabled={disabled || template === null}
          className="py-3"
          onChangeAction={setCarousel}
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
        <ToggleRow
          id="homepage-latest-enabled"
          label={translate("homepage.latest.title")}
          checked={value.latest.enabled}
          className="py-3"
          onChangeAction={(enabled) =>
            patch({ latest: { ...value.latest, enabled } })
          }
        >
          {value.latest.enabled && (
            <div className="grid gap-3 ps-3">
              <div className="w-32 max-w-full">
                <Input
                  id="homepage-latest-limit"
                  label={translate("homepage.latest.limit")}
                  type="number"
                  fullWidth
                  min={HOMEPAGE_LIMITS.latestStories.min}
                  max={HOMEPAGE_LIMITS.latestStories.max}
                  value={value.latest.limit}
                  onChange={(event) =>
                    patch({
                      latest: {
                        ...value.latest,
                        limit: clamp(
                          Number(event.target.value),
                          HOMEPAGE_LIMITS.latestStories,
                        ),
                      },
                    })
                  }
                />
              </div>
              <ToggleRow
                id="homepage-latest-exclude"
                label={translate("homepage.latest.excludeDisplayed")}
                checked={value.latest.excludeDisplayed}
                onChangeAction={(checked) =>
                  patch({
                    latest: { ...value.latest, excludeDisplayed: checked },
                  })
                }
              />
            </div>
          )}
        </ToggleRow>
        {isSectionSupported("categories", website) && (
          <ToggleRow
            id="homepage-categories-enabled"
            label={translate("homepage.categories.title")}
            checked={value.categories.enabled}
            className="py-3"
            onChangeAction={(enabled) =>
              patch({ categories: { ...value.categories, enabled } })
            }
          >
            {value.categories.enabled && (
              <div className="ps-3">
                <HomepageSelector
                  label={translate("homepage.categories.list")}
                  kind="category"
                  ids={value.categories.categoryIds}
                  selected={sources.categoryLabels}
                  max={HOMEPAGE_LIMITS.categorySections}
                  search={sources.categorySearch}
                  disabled={disabled}
                  onChange={(categoryIds) =>
                    patch({ categories: { ...value.categories, categoryIds } })
                  }
                />
              </div>
            )}
          </ToggleRow>
        )}
        {isSectionSupported("ticker", website) && (
          <ToggleRow
            id="homepage-ticker-enabled"
            label={translate("homepage.ticker.title")}
            checked={value.ticker.enabled}
            className="py-3"
            onChangeAction={(enabled) =>
              patch({ ticker: { ...value.ticker, enabled } })
            }
          >
            {value.ticker.enabled && (
              <div className="ps-3">
                <HomepageSelector
                  label={translate("homepage.ticker.headlines")}
                  kind="story"
                  ids={value.ticker.postIds}
                  selected={sources.postLabels}
                  max={HOMEPAGE_LIMITS.tickerHeadlines}
                  search={sources.storySearch}
                  disabled={disabled}
                  onChange={(postIds) =>
                    patch({ ticker: { ...value.ticker, postIds } })
                  }
                />
              </div>
            )}
          </ToggleRow>
        )}
      </fieldset>
    </ExpandablePanel>
  );
}
