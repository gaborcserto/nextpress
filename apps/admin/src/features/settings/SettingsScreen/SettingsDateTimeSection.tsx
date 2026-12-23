import { DateTimeSettings } from "./DateTimeSettings";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

import type { SettingsScreenState } from "./SettingsScreen.types";

type SettingsDateTimeSectionProps = {
  dateTime: SiteDateTime;
  savedDateTime: SiteDateTime;
  dirty: boolean;
  timeZones: readonly string[];
  setForm: SettingsScreenState["setForm"];
};

// Time zone and date format. Cancel restores the last saved value without saving.
export function SettingsDateTimeSection({
  dateTime,
  savedDateTime,
  dirty,
  timeZones,
  setForm,
}: SettingsDateTimeSectionProps) {
  return (
    <div data-slot="date-time" className="admin-settings-slot">
      <DateTimeSettings
        value={dateTime}
        timeZones={timeZones}
        dirty={dirty}
        onChange={(value) =>
          setForm((current) => ({ ...current, dateTime: value }))
        }
        onCancel={() =>
          setForm((current) => ({ ...current, dateTime: savedDateTime }))
        }
      />
    </div>
  );
}
