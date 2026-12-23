import { type Appearance } from "@nextpress/shared";
import { SettingsSavedSchema } from "@nextpress/shared/settings-contracts";
import { useCallback, useRef, useState, type MutableRefObject } from "react";

import { jsonFetcher } from "@/lib/api";

import { buildSettingsPayload } from "../admin-settings";

import type { z } from "zod";

import type {
  ProviderCredentialUpdates,
  SettingsFormValues,
} from "./SettingsScreen.types";

type SavedProviderStatus = z.infer<
  typeof SettingsSavedSchema
>["oauthProviders"][number];

type SettingsSaveOptions = {
  form: SettingsFormValues;
  setForm: (
    update: (current: SettingsFormValues) => SettingsFormValues,
  ) => void;
  setSavedForm: (form: SettingsFormValues) => void;
  loadedRef: MutableRefObject<boolean>;
  loading: boolean;
  loadError: string | null;
};

/** Provider rows keep their configured order; only the status fields come from the saved response. */
function withProviderStatuses(
  statuses: readonly SavedProviderStatus[],
): (current: SettingsFormValues) => SettingsFormValues {
  const statusByProvider = new Map(
    statuses.map((status) => [status.provider, status]),
  );

  return (current) => ({
    ...current,
    oauthProviders: current.oauthProviders.map((provider) => ({
      ...provider,
      ...statusByProvider.get(provider.provider),
    })),
  });
}

export function useSettingsSave({
  form,
  setForm,
  setSavedForm,
  loadedRef,
  loading,
  loadError,
}: SettingsSaveOptions) {
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(
    async (credentials: ProviderCredentialUpdates, appearance?: Appearance) => {
      if (savingRef.current || !loadedRef.current || loading || loadError) {
        return false;
      }

      savingRef.current = true;
      setSaving(true);
      setError(null);

      try {
        const response = await jsonFetcher<unknown>("/api/admin/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            buildSettingsPayload(form, credentials, appearance),
          ),
        });

        const saved = SettingsSavedSchema.parse(response);
        const applyStatuses = withProviderStatuses(saved.oauthProviders);

        setForm(applyStatuses);
        setSavedForm(applyStatuses(form));

        return true;
      } catch {
        setError(
          "Unable to save settings. Your edits are preserved. Please try again.",
        );

        return false;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [form, loadedRef, loading, loadError, setForm, setSavedForm],
  );

  return { saving, error, save };
}
