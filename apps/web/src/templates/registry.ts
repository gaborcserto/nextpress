import "server-only";

import { DEFAULT_APPEARANCE } from "@nextpress/shared";

import { magazineViews } from "./magazine";
import { minimalViews } from "./minimal";

import type { WebsiteTemplate, WebsiteTemplateId } from "./types";

export const websiteTemplates = [
  { id: "minimal", views: minimalViews },
  { id: "magazine", views: magazineViews },
] as const satisfies readonly WebsiteTemplate[];

export function resolveWebsiteTemplate(
  identity: WebsiteTemplateId = DEFAULT_APPEARANCE.websiteTemplate,
) {
  return (
    websiteTemplates.find((entry) => entry.id === identity) ??
    websiteTemplates.find(
      (entry) => entry.id === DEFAULT_APPEARANCE.websiteTemplate,
    ) ??
    websiteTemplates[0]
  );
}
