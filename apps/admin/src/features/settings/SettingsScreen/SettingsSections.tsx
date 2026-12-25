import { AnnouncementSettings } from "./AnnouncementSettings";
import AppearanceSettings from "./AppearanceSettings";
import { SeoDiscoverySettings } from "./SeoDiscoverySettings";
import { SettingsAccountSection } from "./SettingsAccountSection";
import { SettingsDateTimeSection } from "./SettingsDateTimeSection";
import { SettingsOAuthSection } from "./SettingsOAuthSection";
import { SettingsPublishingSection } from "./SettingsPublishingSection";
import { SettingsSiteSection } from "./SettingsSiteSection";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

import type { SettingsScreenState, SettingsText } from "./SettingsScreen.types";
import type { SettingsDirtyState } from "./use-settings-dirty";
import type { AnnouncementState } from "./useAnnouncementSettings";
import type { DiscoveryState } from "./useDiscoverySettings";

type SettingsSectionsProps = {
  settings: SettingsScreenState;
  dirty: SettingsDirtyState;
  announcement: AnnouncementState;
  discovery: DiscoveryState;
  dateTime: SiteDateTime;
  dateTimeDirty: boolean;
  timeZones: readonly string[];
  text: SettingsText;
};

// Two columns of panels; the appearance, announcement and date-time panels keep their
// own state and are only reached through the settings state.
export function SettingsSections({
  settings,
  dirty,
  announcement,
  discovery,
  dateTime,
  dateTimeDirty,
  timeZones,
  text,
}: SettingsSectionsProps) {
  const { form, setForm, savedDateTime } = settings;
  const sections = { form, setForm, text };

  return (
    <div className="admin-settings-frame">
      <div className="admin-settings-columns">
        <div className="admin-settings-column">
          <SettingsSiteSection {...sections} />
          <div
            id="settings-appearance"
            data-slot="appearance"
            className="admin-settings-slot"
          >
            <AppearanceSettings onChangeAction={dirty.updateAppearance} />
          </div>
          <SettingsDateTimeSection
            dateTime={dateTime}
            savedDateTime={savedDateTime}
            dirty={dateTimeDirty}
            timeZones={timeZones}
            setForm={setForm}
          />
          <div data-slot="announcement" className="admin-settings-slot">
            <AnnouncementSettings announcement={announcement} />
          </div>
        </div>
        <div className="admin-settings-column">
          <SeoDiscoverySettings discovery={discovery} />
          <SettingsPublishingSection {...sections} />
          <SettingsAccountSection {...sections} />
          <SettingsOAuthSection {...sections} />
        </div>
      </div>
    </div>
  );
}
