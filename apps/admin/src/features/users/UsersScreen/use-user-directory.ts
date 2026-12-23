import { useCallback, useEffect, useRef, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { UserRow } from "./UsersScreen.types";

// The loaded account list. A newer request aborts an older one, so a slow earlier response
// can never overwrite a fresh list.
export function useUserDirectory() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AdminMessageKey | null>(null);
  const usersRequest = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    usersRequest.current?.abort();
    const controller = new AbortController();
    usersRequest.current = controller;

    return jsonFetcher<UserRow[]>("/api/admin/users", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setUsers(data);
        }
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(apiErrorMessageKey(caught, "users.loadError"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
  }, []);

  const reload = async () => {
    setLoading(true);
    setError(null);
    await load();
  };

  useEffect(() => {
    void load();

    return () => usersRequest.current?.abort();
  }, [load]);

  return { users, setUsers, loading, error, setError, reload };
}

export type UserDirectory = ReturnType<typeof useUserDirectory>;
