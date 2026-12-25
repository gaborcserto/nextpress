import {
  AdminDiscoveryResponseSchema,
  DiscoverySettingsSchema,
  type AdminDiscoveryResponse,
  type DiscoverySettings,
} from "@nextpress/shared/discovery-settings";
import { useCallback, useEffect, useMemo, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

const endpoint = "/api/admin/settings/discovery";

export type DiscoveryState = {
  draft: DiscoverySettings | null;
  /** The server's latest view: the deployment restriction, the effective state and the origin. */
  view: AdminDiscoveryResponse | null;
  dirty: boolean;
  pending: boolean;
  loadFailed: boolean;
  patch: (update: Partial<DiscoverySettings>) => void;
  retry: () => void;
  /** Saves the draft through the discovery endpoint; resolves to whether it was stored. */
  save: () => Promise<boolean>;
};

/**
 * Search indexing and RSS keep their own endpoint and validation, but the page's Save changes action
 * stores them, so no panel needs a second save button.
 */
export function useDiscoverySettings(): DiscoveryState {
  const translate = useTranslations();
  const [saved, setSaved] = useState<AdminDiscoveryResponse | null>(null);
  const [draft, setDraft] = useState<DiscoverySettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchDiscovery(controller.signal)
      .then((view) => {
        setSaved(view);
        setDraft(view.settings);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });

    return () => controller.abort();
  }, [attempt]);

  const dirty = useMemo(
    () =>
      saved !== null &&
      draft !== null &&
      JSON.stringify(saved.settings) !== JSON.stringify(draft),
    [saved, draft],
  );

  const patch = useCallback((update: Partial<DiscoverySettings>) => {
    setDraft((current) => (current ? { ...current, ...update } : current));
  }, []);

  const retry = useCallback(() => {
    setLoadFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  const save = useCallback(async () => {
    // An invalid draft stays on the page with its inline error; it is never sent.
    if (!draft || !DiscoverySettingsSchema.safeParse(draft).success) {
      return false;
    }

    setPending(true);

    try {
      const view = await storeDiscovery(draft);

      setSaved(view);
      setDraft(view.settings);

      return true;
    } catch (failure) {
      showToast(
        translate(apiErrorMessageKey(failure, "seoDiscovery.saveFailed")),
        "error",
      );

      return false;
    } finally {
      setPending(false);
    }
  }, [draft, translate]);

  return {
    draft,
    view: saved,
    dirty,
    pending,
    loadFailed,
    patch,
    retry,
    save,
  };
}

async function fetchDiscovery(signal: AbortSignal) {
  const body = await jsonFetcher<unknown>(endpoint, {
    cache: "no-store",
    signal,
  });

  return parseDiscovery(body);
}

async function storeDiscovery(draft: DiscoverySettings) {
  const body = await jsonFetcher<unknown>(endpoint, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });

  return parseDiscovery(body);
}

function parseDiscovery(body: unknown): AdminDiscoveryResponse {
  const parsed = AdminDiscoveryResponseSchema.safeParse(body);

  if (!parsed.success) {
    throw new Error("Discovery settings response does not match the contract");
  }

  return parsed.data;
}
