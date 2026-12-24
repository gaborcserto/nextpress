import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";

import type { AdminMessageKey } from "@/lib/i18n/messages";

/**
 * The message for a Homepage publish that dropped references, whether it came from a revision or from
 * the working draft. Null when nothing was removed, so the plain success message stays.
 */
export function homepagePublicationMessage(
  publication: HomepagePublicationNotice | null | undefined,
): AdminMessageKey | null {
  if (!publication) {
    return null;
  }

  const removed = publication.removedReferences > 0;

  if (publication.baseFellBack) {
    return removed
      ? "homepage.publication.referencesAndBaseFellBack"
      : "homepage.publication.baseFellBack";
  }

  return removed ? "homepage.publication.referencesRemoved" : null;
}
