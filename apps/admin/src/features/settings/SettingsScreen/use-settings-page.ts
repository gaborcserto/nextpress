import { DEFAULT_SITE_DATE_TIME } from "@nextpress/shared/site-date-time";
import { useRef } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { useSettingsScreen } from "./SettingsScreen.hooks";
import { useSettingsDirtyState } from "./use-settings-dirty";
import {
  useLegacyAnchorScroll,
  useUnsavedChangesGuard,
} from "./use-settings-navigation";
import { useSettingsSubmit } from "./use-settings-submit";
import { useAnnouncementSettings } from "./useAnnouncementSettings";
import { useDiscoverySettings } from "./useDiscoverySettings";

// Everything the settings page needs: load state, the dirty tracking across all panels,
// the announcement, the discovery settings, and the submit flow bound to the form element.
export function useSettingsPage() {
  const text = useTranslations("settings");
  const formRef = useRef<HTMLFormElement>(null);
  const announcement = useAnnouncementSettings();
  const discovery = useDiscoverySettings();
  const settings = useSettingsScreen("SUBSCRIBER");
  const { form, loaded, savedDateTime } = settings;
  const dateTime = form.dateTime ?? DEFAULT_SITE_DATE_TIME;
  const dirty = useSettingsDirtyState({
    formDirty: settings.dirty,
    announcementDirty: announcement.dirty,
    discoveryDirty: discovery.dirty,
    providers: form.oauthProviders.map(({ provider }) => provider),
  });
  const saveSettings = useSettingsSubmit({
    formRef,
    form,
    dateTime,
    saving: settings.saving,
    save: settings.save,
    dirty,
    announcement,
    discovery,
    text,
  });

  useUnsavedChangesGuard(dirty.unsavedChanges);
  useLegacyAnchorScroll(loaded);

  return {
    text,
    formRef,
    settings,
    announcement,
    discovery,
    dirty,
    dateTime,
    dateTimeDirty: JSON.stringify(dateTime) !== JSON.stringify(savedDateTime),
    saveSettings,
  };
}
