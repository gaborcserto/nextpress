import { Alert } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

type UserEditStatusProps = {
  loaded: boolean;
  loadFailed: boolean;
  found: boolean;
  translate: AdminTranslate;
};

// Loading, failure and not-found states, shown in place of the account when it is unavailable.
export function UserEditStatus({
  loaded,
  loadFailed,
  found,
  translate,
}: UserEditStatusProps) {
  return (
    <>
      {loadFailed && (
        <Alert status="error" message={translate("users.accountLoadError")} />
      )}
      {!loaded && !loadFailed && (
        <p role="status">{translate("users.loading")}</p>
      )}
      {loaded && !found && (
        <p role="alert">{translate("users.accountNotFound")}</p>
      )}
    </>
  );
}
