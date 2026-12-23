import {
  FEATURED_LAYOUTS,
  HOMEPAGE_LIMITS,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Section, Select } from "@/ui/primitives";

import { isSectionSupported } from "./homepage-composition";
import styles from "./HomepageCompositionFields.module.css";
import { HomepageModeField } from "./HomepageModeField";
import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

import type { HomepageSectionProps } from "./homepage-section-props";
import type { WebsiteTemplateState } from "../useWebsiteTemplate";

type FeaturedLayout = (typeof FEATURED_LAYOUTS)[number];

export function HomepageFeaturedSection({
  value,
  sources,
  disabled,
  patch,
  website,
}: HomepageSectionProps & { website: WebsiteTemplateState }) {
  const translate = useTranslations();
  const { featured } = value;

  return (
    <Section
      title={translate("homepage.featured.title")}
      desc={translate("homepage.featured.description")}
    >
      <fieldset disabled={disabled} className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-start gap-4">
          <HomepageModeField
            value={featured.mode}
            onChangeAction={(mode) =>
              patch({ featured: { ...featured, mode } })
            }
          />
          {isSectionSupported("featuredLayout", website) && (
            <FeaturedLayoutField
              value={featured.layout}
              onChangeAction={(layout) =>
                patch({ featured: { ...featured, layout } })
              }
            />
          )}
        </div>
        {featured.mode === "manual" ? (
          <FeaturedStoryPicker
            featured={featured}
            sources={sources}
            disabled={disabled}
            patch={patch}
          />
        ) : null}
      </fieldset>
    </Section>
  );
}

function FeaturedStoryPicker({
  featured,
  sources,
  disabled,
  patch,
}: Pick<HomepageSectionProps, "sources" | "disabled" | "patch"> & {
  featured: HomepageSettings["featured"];
}) {
  const translate = useTranslations();

  return (
    <div className={styles.expand}>
      <HomepageSelector
        label={translate("homepage.featured.stories")}
        kind="story"
        ids={featured.postIds}
        selected={sources.postLabels}
        max={HOMEPAGE_LIMITS.featuredPicks}
        search={sources.storySearch}
        disabled={disabled}
        onChange={(postIds) => patch({ featured: { ...featured, postIds } })}
      />
    </div>
  );
}

function FeaturedLayoutField({
  value,
  onChangeAction,
}: {
  value: FeaturedLayout;
  onChangeAction: (layout: FeaturedLayout) => void;
}) {
  const translate = useTranslations();
  const layoutOptions = FEATURED_LAYOUTS.map((layout) => ({
    value: layout,
    label: translate(`settings.layout.${layout}`),
  }));

  return (
    <div className="w-56 max-w-full">
      <Select
        id="homepage-featured-layout"
        label={translate("homepage.featured.layout")}
        value={value}
        options={layoutOptions}
        fullWidth
        onChangeAction={(layout) => {
          const match = FEATURED_LAYOUTS.find((item) => item === layout);

          if (match) {
            onChangeAction(match);
          }
        }}
      />
    </div>
  );
}
