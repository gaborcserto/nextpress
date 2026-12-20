"use client";

import { AppearanceSchema, type WebsiteTemplateId } from "@nextpress/shared";
import { useEffect, useState } from "react";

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

    apiFetch("/api/admin/settings/appearance", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Appearance request failed with ${response.status}`);
        }

        const appearance = AppearanceSchema.parse(await response.json());

        if (!controller.signal.aborted) {
          setState({ status: "ready", template: appearance.websiteTemplate });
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
