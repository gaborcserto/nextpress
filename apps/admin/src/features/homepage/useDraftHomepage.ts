import {
  PublicHomepageSchema,
  type PublicHomepage,
} from "@nextpress/shared/api-contracts";
import {
  AdminHomepageReferencesSchema,
  type AdminHomepageSettings,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";
import { useEffect, useState } from "react";
import { z } from "zod";

import { apiFetch } from "@/lib/api";

import { useWebsiteTemplate } from "./useWebsiteTemplate";

import type { WebsiteTemplateId } from "@nextpress/shared";

export type DraftHomepage = {
  template: WebsiteTemplateId;
  homepage: PublicHomepage;
  // Labels for the draft's own selection, including items the editor's lists do not hold.
  references: AdminHomepageSettings["references"];
};

const DraftHomepageResponseSchema = z.strictObject({
  homepage: PublicHomepageSchema,
  references: AdminHomepageReferencesSchema,
});

const DRAFT_DEBOUNCE_MS = 400;

/**
 * The Home page's unsaved composition, resolved by the API for the active template so Live Preview
 * shows what the editor is changing. Null when there is no Home page draft or it cannot be resolved.
 */
export function useDraftHomepage(
  composition: HomepageSettings | null,
): DraftHomepage | null {
  const website = useWebsiteTemplate(composition !== null);
  const [resolved, setResolved] = useState<{
    key: string;
    draft: DraftHomepage | null;
  } | null>(null);
  const template = website.status === "ready" ? website.template : null;
  const serialized = composition === null ? null : JSON.stringify(composition);
  const key =
    serialized === null || template === null
      ? null
      : `${template}\n${serialized}`;

  useEffect(() => {
    if (serialized === null || template === null || key === null) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      requestDraftHomepage(template, serialized, controller.signal)
        .then((draftResponse) => {
          if (!controller.signal.aborted) {
            setResolved({ key, draft: { template, ...draftResponse } });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResolved({ key, draft: null });
          }
        });
    }, DRAFT_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [serialized, template, key]);

  // The last resolved draft stays on screen while a new one is pending, so the preview does not flicker.
  return key === null ? null : (resolved?.draft ?? null);
}

async function requestDraftHomepage(
  template: WebsiteTemplateId,
  serializedComposition: string,
  signal: AbortSignal,
): Promise<z.infer<typeof DraftHomepageResponseSchema>> {
  const response = await apiFetch("/api/admin/homepage/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      template,
      composition: JSON.parse(serializedComposition),
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Homepage preview failed with ${response.status}`);
  }

  return DraftHomepageResponseSchema.parse(await response.json());
}
