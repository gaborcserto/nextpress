import { DEFAULT_SITE_DATE_TIME } from "@nextpress/shared/site-date-time";
import { useCallback, useRef, useState } from "react";

import { normalizeSettingsForm } from "../admin-settings";
import { useSettingsLoad, type SettingsResponse } from "./use-settings-load";
import { useSettingsSave } from "./use-settings-save";

import type { RoleName } from "@/lib/auth/roles";

import type {
  SettingsFormValues,
  SettingsScreenState,
} from "./SettingsScreen.types";

export function useSettingsScreen(fallbackRole: RoleName): SettingsScreenState {
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);
  const [form, setForm] = useState<SettingsFormValues>(() =>
    normalizeSettingsForm(undefined, fallbackRole),
  );
  const [savedForm, setSavedForm] = useState<SettingsFormValues | null>(null);

  // Only the first successful load fills the form; a later retry must not overwrite edits.
  const handleLoaded = useCallback(
    (data: SettingsResponse) => {
      if (loadedRef.current) {
        return;
      }

      const initial = normalizeSettingsForm(data, fallbackRole);
      setForm(initial);
      setSavedForm(initial);
      loadedRef.current = true;
      setLoaded(true);
    },
    [fallbackRole],
  );
  const { loading, loadError, retry } = useSettingsLoad({
    fallbackRole,
    onLoadedAction: handleLoaded,
  });
  const { saving, error, save } = useSettingsSave({
    form,
    setForm,
    setSavedForm,
    loadedRef,
    loading,
    loadError,
  });

  return {
    form,
    savedDateTime: savedForm?.dateTime ?? DEFAULT_SITE_DATE_TIME,
    dirty:
      savedForm !== null && JSON.stringify(savedForm) !== JSON.stringify(form),
    setForm,
    loaded,
    loadError: loading ? null : loadError,
    retry,
    loading,
    saving,
    error,
    save,
  };
}
