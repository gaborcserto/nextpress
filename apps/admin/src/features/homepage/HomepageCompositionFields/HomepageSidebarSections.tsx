import { HOMEPAGE_LIMITS } from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Input, ToggleRow } from "@/ui/primitives";

import { clamp } from "./homepage-composition";
import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

import type { HomepageSectionProps } from "./homepage-section-props";

function LatestLimitField({
  value,
  disabled,
  onChangeAction,
}: {
  value: number;
  disabled: boolean;
  onChangeAction: (limit: number) => void;
}) {
  const translate = useTranslations();

  return (
    <div className="w-32 max-w-full">
      <Input
        id="homepage-latest-limit"
        label={translate("homepage.latest.limit")}
        type="number"
        fullWidth
        min={HOMEPAGE_LIMITS.latestStories.min}
        max={HOMEPAGE_LIMITS.latestStories.max}
        value={value}
        disabled={disabled}
        onChange={(event) =>
          onChangeAction(
            clamp(Number(event.target.value), HOMEPAGE_LIMITS.latestStories),
          )
        }
      />
    </div>
  );
}

/** The Latest stories switch with its limit and the option to leave out stories already shown. */
export function HomepageLatestToggle({
  value,
  patch,
  disabled,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { latest } = value;

  return (
    <ToggleRow
      id="homepage-latest-enabled"
      label={translate("homepage.latest.title")}
      checked={latest.enabled}
      className="py-3"
      onChangeAction={(enabled) => patch({ latest: { ...latest, enabled } })}
    >
      {latest.enabled && (
        <div className="grid gap-3 ps-3">
          <LatestLimitField
            value={latest.limit}
            disabled={disabled}
            onChangeAction={(limit) => patch({ latest: { ...latest, limit } })}
          />
          <ToggleRow
            id="homepage-latest-exclude"
            label={translate("homepage.latest.excludeDisplayed")}
            checked={latest.excludeDisplayed}
            onChangeAction={(checked) =>
              patch({ latest: { ...latest, excludeDisplayed: checked } })
            }
          />
        </div>
      )}
    </ToggleRow>
  );
}

export function HomepageCategoriesToggle({
  value,
  sources,
  patch,
  disabled,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { categories } = value;

  return (
    <ToggleRow
      id="homepage-categories-enabled"
      label={translate("homepage.categories.title")}
      checked={categories.enabled}
      className="py-3"
      onChangeAction={(enabled) =>
        patch({ categories: { ...categories, enabled } })
      }
    >
      {categories.enabled && (
        <div className="ps-3">
          <HomepageSelector
            label={translate("homepage.categories.list")}
            kind="category"
            ids={categories.categoryIds}
            selected={sources.categoryLabels}
            max={HOMEPAGE_LIMITS.categorySections}
            search={sources.categorySearch}
            disabled={disabled}
            onChange={(categoryIds) =>
              patch({ categories: { ...categories, categoryIds } })
            }
          />
        </div>
      )}
    </ToggleRow>
  );
}

export function HomepageTickerToggle({
  value,
  sources,
  patch,
  disabled,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { ticker } = value;

  return (
    <ToggleRow
      id="homepage-ticker-enabled"
      label={translate("homepage.ticker.title")}
      checked={ticker.enabled}
      className="py-3"
      onChangeAction={(enabled) => patch({ ticker: { ...ticker, enabled } })}
    >
      {ticker.enabled && (
        <div className="ps-3">
          <HomepageSelector
            label={translate("homepage.ticker.headlines")}
            kind="story"
            ids={ticker.postIds}
            selected={sources.postLabels}
            max={HOMEPAGE_LIMITS.tickerHeadlines}
            search={sources.storySearch}
            disabled={disabled}
            onChange={(postIds) => patch({ ticker: { ...ticker, postIds } })}
          />
        </div>
      )}
    </ToggleRow>
  );
}
