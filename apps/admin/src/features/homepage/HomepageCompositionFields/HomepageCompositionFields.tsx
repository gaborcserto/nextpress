import {
  type HomepageSectionKey,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";

import {
  activeTemplate,
  isCarouselShown,
  isSectionSupported,
  mergeVisibleOrder,
  shownSections,
} from "./homepage-composition";
import { HomepageCarouselSection } from "./HomepageCarouselSection";
import { HomepageFeaturedSection } from "./HomepageFeaturedSection";
import {
  HomepageCategoriesSection,
  HomepageTickerSection,
} from "./HomepageListSections";
import { HomepageSectionList } from "../HomepageSectionList/HomepageSectionList";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { HomepageSectionView } from "../HomepageSectionList/HomepageSectionList";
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
 * The optional Homepage sections the public template in use renders, as one card each, in the
 * configured order. Sections that template does not render are not shown at all. Reordering the
 * shown cards writes back only their positions, and a hidden section keeps its place, selection,
 * order and limits for when a template uses it again.
 */
export function HomepageCompositionFields({
  value,
  sources,
  website,
  onChangeAction,
  disabled = false,
}: HomepageCompositionFieldsProps) {
  const translate = useTranslations();

  const patch = (update: Partial<HomepageSettings>) =>
    onChangeAction({ ...value, ...update });
  const sectionProps = { value, sources, disabled, patch };
  const template = activeTemplate(website);
  const views: Record<HomepageSectionKey, HomepageSectionView> = {
    carousel: {
      key: "carousel",
      title: translate("homepage.carousel.title"),
      summary: carouselSummary(value, translate),
      note: carouselNote(website, translate),
      enabled: isCarouselShown(value, website),
      // The switch names the template it changes, so it waits until that template is known.
      switchDisabled: template === null,
      onToggle: (on) => setCarouselVisibility(on, value, patch, template),
      body: <HomepageCarouselSection {...sectionProps} />,
    },
    featured: {
      key: "featured",
      title: translate("homepage.featured.title"),
      summary: featuredSummary(value, website, translate),
      enabled: value.featured.enabled,
      switchDisabled: false,
      onToggle: (enabled) =>
        patch({ featured: { ...value.featured, enabled } }),
      body: <HomepageFeaturedSection {...sectionProps} website={website} />,
    },
    categories: {
      key: "categories",
      title: translate("homepage.categories.title"),
      summary: translate("homepage.summary.categories", {
        count: value.categories.categoryIds.length,
      }),
      enabled: value.categories.enabled,
      switchDisabled: false,
      onToggle: (enabled) =>
        patch({ categories: { ...value.categories, enabled } }),
      body: <HomepageCategoriesSection {...sectionProps} />,
    },
    ticker: {
      key: "ticker",
      title: translate("homepage.ticker.title"),
      summary: translate("homepage.summary.headlines", {
        count: value.ticker.postIds.length,
      }),
      enabled: value.ticker.enabled,
      switchDisabled: false,
      onToggle: (enabled) => patch({ ticker: { ...value.ticker, enabled } }),
      body: <HomepageTickerSection {...sectionProps} />,
    },
  };
  const visible = shownSections(value.order, website);

  return (
    <HomepageSectionList
      sections={visible.map((key) => views[key])}
      disabled={disabled}
      onOrderChange={(nextVisible) =>
        patch({ order: mergeVisibleOrder(value.order, visible, nextVisible) })
      }
    />
  );
}

/**
 * The carousel switch changes only the public template in use. The public site shows the carousel
 * when the section is on and the template allows it, so turning the section on for one template must
 * not show it on the other: while the section is off, the other template's stored choice is not in
 * effect, and is cleared so that enabling here leaves its output unchanged.
 */
function setCarouselVisibility(
  on: boolean,
  value: HomepageSettings,
  patch: (update: Partial<HomepageSettings>) => void,
  template: ReturnType<typeof activeTemplate>,
) {
  if (template === null) {
    return;
  }

  const other = template === "minimal" ? "magazine" : "minimal";
  const otherShown = value.carousel.enabled && value.carousel.visibleOn[other];
  const visibleOn = {
    ...value.carousel.visibleOn,
    [template]: on,
    ...(on && !value.carousel.enabled ? { [other]: false } : {}),
  };

  patch({
    carousel: {
      ...value.carousel,
      enabled: on || otherShown,
      visibleOn,
    },
  });
}

type Translate = AdminTranslate;

function carouselSummary(value: HomepageSettings, translate: Translate) {
  const { carousel } = value;
  const count =
    carousel.mode === "automatic"
      ? translate("homepage.summary.slides", { count: carousel.slides })
      : translate("homepage.summary.stories", {
          count: carousel.contentIds.length,
        });

  return `${translate(modeKey(carousel.mode))} · ${count}`;
}

function featuredSummary(
  value: HomepageSettings,
  website: WebsiteTemplateState,
  translate: Translate,
) {
  const { featured } = value;
  const parts = [translate(modeKey(featured.mode))];

  if (isSectionSupported("featuredLayout", website)) {
    parts.push(translate(`settings.layout.${featured.layout}`));
  }

  if (featured.mode === "manual") {
    parts.push(
      translate("homepage.summary.stories", { count: featured.postIds.length }),
    );
  }

  return parts.join(" · ");
}

// Only a failed template read is explained: the switch cannot name the template it would change.
function carouselNote(website: WebsiteTemplateState, translate: Translate) {
  if (website.status === "error") {
    return translate("homepage.carousel.templateUnavailable");
  }

  return undefined;
}

function modeKey(mode: HomepageSettings["featured"]["mode"]) {
  return mode === "manual" ? "homepage.mode.manual" : "homepage.mode.automatic";
}
