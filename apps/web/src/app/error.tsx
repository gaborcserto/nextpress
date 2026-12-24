"use client";

import { useWebsiteTemplate } from "@/lib/website-template-context";
import { errorViewsFor } from "@/templates/error-views";

/**
 * Route-level 500 in the active template's design, or the generic design when the template
 * provides none. The layout supplies the template and nothing here fetches data, so the page
 * renders even when the API is down.
 */
export default function PublicError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { ServerError } = errorViewsFor(useWebsiteTemplate());

  return <ServerError digest={error.digest} onRetry={reset} />;
}
