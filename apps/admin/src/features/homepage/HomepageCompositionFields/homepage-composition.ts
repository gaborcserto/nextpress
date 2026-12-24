import {
  homepageSectionSupported,
  type HomepageSection,
  type HomepageSectionKey,
  type HomepageSettings,
  type HomepageTemplate,
} from "@nextpress/shared/homepage-settings";

import type { WebsiteTemplateState } from "../useWebsiteTemplate";

/** The template the public site uses now, or null while that is unknown. */
export function activeTemplate(website: WebsiteTemplateState) {
  return website.status === "ready" ? website.template : null;
}

/**
 * Whether a section or control belongs to the public template in use. Unknown templates hide
 * template-specific controls rather than offering settings that may not apply.
 */
export function isSectionSupported(
  section: HomepageSection,
  website: WebsiteTemplateState,
) {
  const template = activeTemplate(website);

  return template !== null && homepageSectionSupported(section, template);
}

/**
 * The optional sections the editor shows for the template in use. Sections only one template renders
 * are hidden entirely, not shown with a note. While the template is unknown, only sections every
 * template renders are shown, so a Magazine-only card never flashes in on Minimal.
 */
export function shownSections(
  order: readonly HomepageSectionKey[],
  website: WebsiteTemplateState,
): HomepageSectionKey[] {
  const template = activeTemplate(website);

  return order.filter((key) => {
    if (template !== null) {
      return homepageSectionSupported(key, template);
    }

    return bothTemplates(key);
  });
}

function bothTemplates(section: HomepageSection) {
  const templates: HomepageTemplate[] = ["minimal", "magazine"];

  return templates.every((template) =>
    homepageSectionSupported(section, template),
  );
}

/**
 * Writes a new order of the visible sections back into the full order. Hidden sections keep their
 * positions and are not touched, so reordering on one template never moves another template's sections.
 */
export function mergeVisibleOrder(
  order: readonly HomepageSectionKey[],
  visible: readonly HomepageSectionKey[],
  nextVisible: readonly HomepageSectionKey[],
): HomepageSectionKey[] {
  let next = 0;

  return order.map((key) => {
    if (!visible.includes(key)) {
      return key;
    }

    const replacement = nextVisible[next] ?? key;
    next += 1;

    return replacement;
  });
}

/** The carousel follows the public template in use; the other template keeps its own visibility. */
export function isCarouselShown(
  value: HomepageSettings,
  website: WebsiteTemplateState,
) {
  const template = activeTemplate(website);

  return (
    template !== null &&
    value.carousel.enabled &&
    value.carousel.visibleOn[template]
  );
}

export function clamp(value: number, limits: { min: number; max: number }) {
  if (!Number.isFinite(value)) {
    return limits.min;
  }

  return Math.min(limits.max, Math.max(limits.min, Math.round(value)));
}
