import {
  homepageSectionSupported,
  type HomepageSection,
  type HomepageSettings,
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
