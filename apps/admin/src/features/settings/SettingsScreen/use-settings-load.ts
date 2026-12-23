import { SettingsResponseSchema } from "@nextpress/shared/settings-contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { jsonFetcher } from "@/lib/api";

import type { z } from "zod";

import type { RoleName } from "@/lib/auth/roles";

export type SettingsResponse = z.infer<typeof SettingsResponseSchema>;

/**
 * Requests the saved settings for a role context. Each successful response is passed to
 * `onLoadedAction`; retry refetches after a failure, and a change of role starts a new request.
 */
export function useSettingsLoad({
  fallbackRole,
  onLoadedAction,
}: {
  fallbackRole: RoleName;
  onLoadedAction: (data: SettingsResponse) => void;
}) {
  const [loadError, setLoadError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const loadContext = useMemo(() => ({ fallbackRole }), [fallbackRole]);
  const [settledContext, setSettledContext] = useState<
    typeof loadContext | null
  >(null);
  const loading = settledContext !== loadContext;

  const load = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;

    return jsonFetcher<unknown>("/api/admin/settings", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadError(null);
        onLoadedAction(SettingsResponseSchema.parse(response));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadError("Unable to load settings. Please try again.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSettledContext(loadContext);
        }
      });
  }, [loadContext, onLoadedAction]);

  const retry = async () => {
    setSettledContext(null);
    setLoadError(null);
    await load();
  };

  useEffect(() => {
    void load();

    return () => request.current?.abort();
  }, [load]);

  return { loading, loadError, retry };
}
