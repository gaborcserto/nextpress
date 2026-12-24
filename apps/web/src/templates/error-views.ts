"use client";

import { GenericNotFound } from "./generic/GenericNotFound";
import { GenericServerError } from "./generic/GenericServerError";
import { MagazineNotFound } from "./magazine/MagazineNotFound";
import { MagazineServerError } from "./magazine/MagazineServerError";
import { MinimalNotFound } from "./minimal/MinimalNotFound";
import { MinimalServerError } from "./minimal/MinimalServerError";

import type { ComponentType } from "react";

export type ServerErrorViewProps = { digest?: string; onRetry: () => void };

export type ErrorViews = {
  NotFound: ComponentType;
  ServerError: ComponentType<ServerErrorViewProps>;
};

/**
 * A template opts in to its own error pages by listing both components here. A template that is
 * not listed, or an unknown template id, uses the generic pages that follow the Admin's design.
 */
const templateErrorViews = new Map<string, ErrorViews>([
  [
    "magazine",
    { NotFound: MagazineNotFound, ServerError: MagazineServerError },
  ],
  ["minimal", { NotFound: MinimalNotFound, ServerError: MinimalServerError }],
]);

const genericErrorViews: ErrorViews = {
  NotFound: GenericNotFound,
  ServerError: GenericServerError,
};

export function errorViewsFor(template: string): ErrorViews {
  return templateErrorViews.get(template) ?? genericErrorViews;
}
