import { MagazinePostCards } from "./magazine/MagazineStory";
import { MinimalPostCards } from "./minimal/MinimalStory";

import type { WebsiteTemplateId } from "@nextpress/shared";

/**
 * Card lists for client-rendered batches (Load more). Each template owns its card markup;
 * the archive only names the template.
 */
export const postCardsByTemplate = {
  minimal: MinimalPostCards,
  magazine: MagazinePostCards,
} as const satisfies Record<WebsiteTemplateId, unknown>;
