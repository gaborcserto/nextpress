import { useEffect, useEffectEvent, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";

import type { RoleName } from "@/lib/auth/roles";

import type { UserDirectory } from "./use-user-directory";

type DefaultRoleOptions = Pick<UserDirectory, "setError"> & {
  onLoaded: (role: RoleName) => void;
};

// The site's default role for new accounts. It is read once; a failure is reported on the list.
export function useDefaultUserRole({ setError, onLoaded }: DefaultRoleOptions) {
  const [defaultRole, setDefaultRole] = useState<RoleName>("SUBSCRIBER");
  const handleLoaded = useEffectEvent(onLoaded);

  useEffect(() => {
    const controller = new AbortController();
    void jsonFetcher<{ defaultUserRole: RoleName }>("/api/admin/settings", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((settings) => {
        if (!controller.signal.aborted) {
          setDefaultRole(settings.defaultUserRole);
          handleLoaded(settings.defaultUserRole);
        }
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(apiErrorMessageKey(caught, "users.defaultRoleError"));
        }
      });

    return () => controller.abort();
  }, [setError]);

  return defaultRole;
}
