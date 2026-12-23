import { useCallback, useState, type FormEvent } from "react";

import { readCredentialUpdates } from "./settings-form";

import type { Appearance } from "@nextpress/shared";

import type { OAuthProviderName } from "@/lib/auth/oauth-providers";

type DirtyOptions = {
  formDirty: boolean;
  announcementDirty: boolean;
  providers: readonly OAuthProviderName[];
};

// Unsaved changes come from four places: the main form, client secrets typed into the
// provider fields, the appearance selection, and the announcement.
export function useSettingsDirtyState({
  formDirty,
  announcementDirty,
  providers,
}: DirtyOptions) {
  const [credentialsDirty, setCredentialsDirty] = useState(false);
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  const [appearanceDirty, setAppearanceDirty] = useState(false);

  // Stable across renders: the appearance panel reloads only when its own retry changes.
  const updateAppearance = useCallback(
    (selection: Appearance, changed: boolean) => {
      setAppearance(selection);
      setAppearanceDirty(changed);
    },
    [],
  );

  function updateCredentialsDirty(event: FormEvent<HTMLFormElement>) {
    if (
      event.target instanceof HTMLInputElement &&
      event.target.type === "password"
    ) {
      const updates = readCredentialUpdates(event.currentTarget, providers);
      setCredentialsDirty(Object.keys(updates).length > 0);
    }
  }

  return {
    appearance,
    appearanceDirty,
    setAppearanceDirty,
    credentialsDirty,
    setCredentialsDirty,
    updateAppearance,
    updateCredentialsDirty,
    unsavedChanges:
      formDirty || credentialsDirty || appearanceDirty || announcementDirty,
  };
}

export type SettingsDirtyState = ReturnType<typeof useSettingsDirtyState>;
