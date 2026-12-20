"use client";

import {
  FEATURED_LAYOUTS,
  HOMEPAGE_LIMITS,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Input, Section, SegmentedControl, Select } from "@/ui/primitives";

import {
  clamp,
  isCarouselShown,
  isSectionSupported,
} from "./homepage-composition";
import styles from "./HomepageCompositionFields.module.css";
import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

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
  const translate = useTranslations();

  const modeOptions = [
    {
      value: "automatic" as const,
      label: translate("homepage.mode.automatic"),
    },
    { value: "manual" as const, label: translate("homepage.mode.manual") },
  ];
  const layoutOptions = FEATURED_LAYOUTS.map((layout) => ({
    value: layout,
    label: translate(`settings.layout.${layout}`),
  }));

  const patch = (update: Partial<HomepageSettings>) =>
    onChangeAction({ ...value, ...update });

  return (
    <>
      {isCarouselShown(value, website) && (
        <Section
          title={translate("homepage.carousel.title")}
          desc={translate("homepage.carousel.description")}
        >
          <fieldset disabled={disabled} className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-start gap-4">
              <div className="form-control grid min-w-0 justify-items-start">
                <span className="label mb-1 leading-normal">
                  <span className="label-text">
                    {translate("homepage.mode.label")}
                  </span>
                </span>
                <SegmentedControl
                  label={translate("homepage.mode.label")}
                  value={value.carousel.mode}
                  options={modeOptions}
                  onChangeAction={(mode) =>
                    patch({ carousel: { ...value.carousel, mode } })
                  }
                />
              </div>
              {value.carousel.mode === "automatic" ? (
                <div className="w-36 max-w-full">
                  <Input
                    id="homepage-carousel-slides"
                    label={translate("homepage.carousel.slides")}
                    hint={translate("homepage.carousel.slidesHint", {
                      min: HOMEPAGE_LIMITS.carouselSlides.min,
                      max: HOMEPAGE_LIMITS.carouselSlides.max,
                    })}
                    type="number"
                    fullWidth
                    min={HOMEPAGE_LIMITS.carouselSlides.min}
                    max={HOMEPAGE_LIMITS.carouselSlides.max}
                    value={value.carousel.slides}
                    onChange={(event) =>
                      patch({
                        carousel: {
                          ...value.carousel,
                          slides: clamp(
                            Number(event.target.value),
                            HOMEPAGE_LIMITS.carouselSlides,
                          ),
                        },
                      })
                    }
                  />
                </div>
              ) : null}
            </div>
            {value.carousel.mode === "manual" ? (
              <div className={styles.expand}>
                <HomepageSelector
                  label={translate("homepage.carousel.stories")}
                  kind="content"
                  ids={value.carousel.contentIds}
                  selected={sources.storyLabels}
                  max={HOMEPAGE_LIMITS.carouselPicks}
                  search={sources.contentSearch}
                  disabled={disabled}
                  onChange={(contentIds) =>
                    patch({ carousel: { ...value.carousel, contentIds } })
                  }
                />
              </div>
            ) : null}
          </fieldset>
        </Section>
      )}

      {value.featured.enabled && (
        <Section
          title={translate("homepage.featured.title")}
          desc={translate("homepage.featured.description")}
        >
          <fieldset disabled={disabled} className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-start gap-4">
              <div className="form-control grid min-w-0 justify-items-start">
                <span className="label mb-1 leading-normal">
                  <span className="label-text">
                    {translate("homepage.mode.label")}
                  </span>
                </span>
                <SegmentedControl
                  label={translate("homepage.mode.label")}
                  value={value.featured.mode}
                  options={modeOptions}
                  onChangeAction={(mode) =>
                    patch({ featured: { ...value.featured, mode } })
                  }
                />
              </div>
              {isSectionSupported("featuredLayout", website) && (
                <div className="w-56 max-w-full">
                  <Select
                    id="homepage-featured-layout"
                    label={translate("homepage.featured.layout")}
                    value={value.featured.layout}
                    options={layoutOptions}
                    fullWidth
                    onChangeAction={(layout) => {
                      const match = FEATURED_LAYOUTS.find(
                        (item) => item === layout,
                      );

                      if (match) {
                        patch({
                          featured: { ...value.featured, layout: match },
                        });
                      }
                    }}
                  />
                </div>
              )}
            </div>
            {value.featured.mode === "manual" ? (
              <div className={styles.expand}>
                <HomepageSelector
                  label={translate("homepage.featured.stories")}
                  kind="story"
                  ids={value.featured.postIds}
                  selected={sources.postLabels}
                  max={HOMEPAGE_LIMITS.featuredPicks}
                  search={sources.storySearch}
                  disabled={disabled}
                  onChange={(postIds) =>
                    patch({ featured: { ...value.featured, postIds } })
                  }
                />
              </div>
            ) : null}
          </fieldset>
        </Section>
      )}
    </>
  );
}
