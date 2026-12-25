import { AdminAsyncButton, Alert } from "@/ui/primitives";

import { SettingsSections } from "./SettingsSections";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";
import type { RefObject, FormEvent } from "react";

import type { SettingsScreenState, SettingsText } from "./SettingsScreen.types";
import type { SettingsDirtyState } from "./use-settings-dirty";
import type { AnnouncementState } from "./useAnnouncementSettings";
import type { DiscoveryState } from "./useDiscoverySettings";

type SettingsFormProps = {
  formRef: RefObject<HTMLFormElement | null>;
  settings: SettingsScreenState;
  dirty: SettingsDirtyState;
  announcement: AnnouncementState;
  discovery: DiscoveryState;
  dateTime: SiteDateTime;
  dateTimeDirty: boolean;
  timeZones: readonly string[];
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  text: SettingsText;
};

// The single settings form: load and save alerts, then the panels. Credentials are
// read from this form's DOM, so every panel stays inside it.
export function SettingsForm({
  formRef,
  settings,
  dirty,
  announcement,
  discovery,
  dateTime,
  dateTimeDirty,
  timeZones,
  onSubmit,
  text,
}: SettingsFormProps) {
  const { saving, loading, loadError, error, retry } = settings;

  return (
    <div className="admin-settings-workspace">
      <form
        id="admin-settings-form"
        ref={formRef}
        noValidate
        onChange={dirty.updateCredentialsDirty}
        onSubmit={(event) => void onSubmit(event)}
        className="grid min-w-0 gap-6"
      >
        <Alert message={loadError ? text("loadError") : null} status="error" />
        {loadError && (
          <AdminAsyncButton loading={loading} onClick={() => void retry()}>
            {text("retryLoad")}
          </AdminAsyncButton>
        )}
        <Alert message={error ? text("saveError") : null} status="error" />
        <fieldset disabled={saving} className="min-w-0">
          <SettingsSections
            settings={settings}
            dirty={dirty}
            announcement={announcement}
            discovery={discovery}
            dateTime={dateTime}
            dateTimeDirty={dateTimeDirty}
            timeZones={timeZones}
            text={text}
          />
          <div className="admin-settings-save">
            <p
              role="status"
              className="text-sm font-medium text-(--text-muted)"
            >
              {saving
                ? text("saving")
                : dirty.unsavedChanges
                  ? text("unsaved")
                  : ""}
            </p>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
