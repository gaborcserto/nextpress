"use client";

import { useWebsiteTemplate } from "@/lib/website-template-context";
import { errorViewsFor } from "@/templates/error-views";

/**
 * The 404 in the active template's design, or the generic design when the template provides none.
 * The layout supplies the template, so the page needs no data and no shell.
 */
export function PublicNotFoundContent() {
  const { NotFound } = errorViewsFor(useWebsiteTemplate());

  return <NotFound />;
}
