import type { SiteDateTime } from "@nextpress/shared/site-date-time";
import type { Dispatch, SetStateAction } from "react";

import type { useTranslations } from "@/lib/i18n/use-translations";

import type {
  ProviderCredentialUpdates,
  SettingsFormValues,
} from "../admin-settings";

export type {
  ProviderCredentialUpdates,
  SettingsFormValues,
} from "../admin-settings";

export type SettingsScreenState = {
  form: SettingsFormValues;
  savedDateTime: SiteDateTime;
  dirty: boolean;
  setForm: Dispatch<SetStateAction<SettingsFormValues>>;
  loaded: boolean;
  loadError: string | null;
  retry: () => Promise<void>;
  loading: boolean;
  saving: boolean;
  error: string | null;
  save: (
    credentials: ProviderCredentialUpdates,
    appearance?: import("@nextpress/shared").Appearance,
  ) => Promise<boolean>;
};

// The "settings" namespace translator shared by every settings section.
export type SettingsText = ReturnType<typeof useTranslations<"settings">>;
