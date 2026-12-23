import { AppearanceCatalogSchema, AppearanceSchema } from "@nextpress/shared";
import { useEffect, useEffectEvent, useState } from "react";

import { jsonFetcher } from "@/lib/api";

import type { z } from "zod";

const endpoint = "/api/admin/settings/appearance";

export type AppearanceSelection = z.infer<typeof AppearanceSchema>;
export type AppearanceCatalog = z.infer<typeof AppearanceCatalogSchema>;

function readSelection(payload: unknown, catalog: AppearanceCatalog) {
  const selection = AppearanceSchema.parse(payload);

  if (!catalog.some(({ id }) => id === selection.websiteTemplate)) {
    throw new Error("Appearance is unavailable in the catalog");
  }

  return selection;
}

/**
 * Loads the saved appearance and its template catalog. Reporting goes through an effect event, so a
 * parent that passes a new handler on each render cannot re-fetch the saved appearance and undo a switch.
 */
export function useAppearanceSettings(
  onChangeAction: (selection: AppearanceSelection, dirty: boolean) => void,
) {
  const reportSelection = useEffectEvent(onChangeAction);
  const [catalog, setCatalog] = useState<AppearanceCatalog>([]);
  const [selection, setSelection] = useState<AppearanceSelection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { cache: "no-store", signal: controller.signal } as const;

    void Promise.all([
      jsonFetcher<unknown>(endpoint, options),
      jsonFetcher<unknown>(`${endpoint}/catalog`, options),
    ])
      .then(([appearance, metadata]) => {
        if (controller.signal.aborted) {
          return;
        }

        const templates = AppearanceCatalogSchema.parse(metadata);
        const active = readSelection(appearance, templates);
        setCatalog(templates);
        setSelection(active);
        reportSelection(active, false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });

    return () => controller.abort();
  }, [attempt]);

  function changeSelection(next: AppearanceSelection) {
    setSelection(next);
    onChangeAction(next, true);
  }

  function retry() {
    setLoadFailed(false);
    setAttempt((previous) => previous + 1);
  }

  return { catalog, selection, loadFailed, changeSelection, retry };
}
