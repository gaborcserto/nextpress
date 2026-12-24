import {
  AppearanceSchema,
  WEBSITE_TEMPLATE_IDS,
  type WebsiteTemplateId,
} from "@nextpress/shared";
import { useEffect, useState } from "react";
import { z } from "zod";

import { apiFetch } from "@/lib/api";

export type WebsiteTemplateState =
  | { status: "loading" }
  | { status: "ready"; template: WebsiteTemplateId }
  | { status: "error" };

/**
 * The template the public site currently uses. The Home page editor scopes the carousel control to
 * it, so the control is disabled until the value is known.
 */
export function useWebsiteTemplate(enabled = true): WebsiteTemplateState {
  const [state, setState] = useState<WebsiteTemplateState>({
    status: "loading",
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();

    readWebsiteTemplate(controller.signal)
      .then((template) => {
        if (!controller.signal.aborted) {
          setState({ status: "ready", template });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: "error" });
        }
      });

    return () => controller.abort();
  }, [enabled]);

  return state;
}

/**
 * Editors cannot read the Admin appearance settings, but the template the public site uses is public,
 * so the Home page editor falls back to the public settings for it. Nothing else is read from them.
 */
async function readWebsiteTemplate(
  signal: AbortSignal,
): Promise<WebsiteTemplateId> {
  const response = await apiFetch("/api/admin/settings/appearance", { signal });

  if (response.ok) {
    return AppearanceSchema.parse(await response.json()).websiteTemplate;
  }

  if (response.status !== 403) {
    throw new Error(`Appearance request failed with ${response.status}`);
  }

  const publicResponse = await apiFetch("/api/public/settings", { signal });

  if (!publicResponse.ok) {
    throw new Error(
      `Public settings request failed with ${publicResponse.status}`,
    );
  }

  const { appearance } = PublicTemplateSchema.parse(
    await publicResponse.json(),
  );
  const template = WEBSITE_TEMPLATE_IDS.find(
    (id) => id === appearance?.websiteTemplate,
  );

  if (!template) {
    throw new Error("The public site template is not recognised");
  }

  return template;
}

const PublicTemplateSchema = z.object({
  appearance: z.object({ websiteTemplate: z.string() }).optional(),
});
