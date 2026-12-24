import { HOMEPAGE_LIMITS } from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";

import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

import type { HomepageSectionProps } from "./homepage-section-props";

/** Category sections: the category cards the Magazine template shows. */
export function HomepageCategoriesSection({
  value,
  sources,
  disabled,
  patch,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { categories } = value;

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4">
      <p className="text-(--text-muted)">
        {translate("homepage.categories.description")}
      </p>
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
    </fieldset>
  );
}

/** Headlines ticker: the headlines you choose, shown as a strip on the Magazine template. */
export function HomepageTickerSection({
  value,
  sources,
  disabled,
  patch,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { ticker } = value;

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4">
      <p className="text-(--text-muted)">
        {translate("homepage.ticker.description")}
      </p>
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
    </fieldset>
  );
}
