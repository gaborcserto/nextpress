import "server-only";

import {
  APPEARANCE_CATALOG,
  normalizeAppearance,
  type WebsiteTemplateId,
} from "@nextpress/shared";

import { resolveWebsiteTemplate } from "@/templates/registry";

import type { CSSProperties } from "react";

import type { TemplateSettings } from "@/templates/types";

/**
 * Accent palettes come from the shared catalog, so the custom properties on <html> always
 * match the values the admin validated and the contrast tests checked.
 */
export function accentStyle(
  websiteTemplate: WebsiteTemplateId,
  accentId: string,
): CSSProperties {
  const palette = APPEARANCE_CATALOG.find(
    ({ id }) => id === websiteTemplate,
  )?.accents.find(({ id }) => id === accentId);

  if (!palette) {
    return {};
  }

  // React's CSSProperties type does not list custom properties.
  return {
    "--np-accent-light": palette.light.accent,
    "--np-accent-light-text": palette.light.text,
    "--np-accent-dark": palette.dark.accent,
    "--np-accent-dark-text": palette.dark.text,
  } as CSSProperties;
}

/** One resolver for the document and every route; registry imports stay server-only. */
export function resolveWebsiteAppearance(value: unknown) {
  const appearance = normalizeAppearance(value);
  const template = resolveWebsiteTemplate(appearance.websiteTemplate);
  const settings: TemplateSettings = appearance.templateSettings[template.id];

  return {
    websiteTemplate: template.id,
    colorMode: appearance.colorMode,
    views: template.views,
    settings,
    accent: accentStyle(template.id, settings.accent),
  };
}
