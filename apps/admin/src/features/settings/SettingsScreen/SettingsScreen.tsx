"use client";

import { FaSave } from "react-icons/fa";

import { AdminAsyncButton } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { SettingsForm } from "./SettingsForm";
import { SettingsLoadState } from "./SettingsLoadState";
import { useSettingsPage } from "./use-settings-page";

// Site-wide settings on one page. Each panel saves through this form, so one save
// covers every change and the unsaved-changes guard covers all of them.
export default function SettingsScreen({
  timeZones = ["UTC"],
}: {
  timeZones?: readonly string[];
}) {
  const page = useSettingsPage();
  const { text, settings } = page;
  // A save before these drafts load would store the main form and skip their panels without any notice.
  const panelsLoaded = Boolean(page.announcement.draft && page.discovery.draft);

  if (!settings.loaded) {
    return (
      <SettingsLoadState
        loading={settings.loading}
        loadError={settings.loadError}
        retry={settings.retry}
        text={text}
      />
    );
  }

  return (
    <AdminPageLayout
      title={text("title")}
      workspace="settings"
      description={text("description")}
      actions={
        <AdminAsyncButton
          type="submit"
          form="admin-settings-form"
          color="primary"
          loading={settings.saving}
          // Save stays disabled until a loaded value differs from the saved baseline, across every panel.
          disabled={
            settings.loading ||
            !!settings.loadError ||
            !panelsLoaded ||
            !(page.dirty.unsavedChanges || page.dateTimeDirty)
          }
          icon={FaSave}
        >
          <span className="min-w-0">{text("save")}</span>
        </AdminAsyncButton>
      }
    >
      <SettingsForm
        formRef={page.formRef}
        settings={settings}
        dirty={page.dirty}
        announcement={page.announcement}
        discovery={page.discovery}
        dateTime={page.dateTime}
        dateTimeDirty={page.dateTimeDirty}
        timeZones={timeZones}
        onSubmit={page.saveSettings}
        text={text}
      />
    </AdminPageLayout>
  );
}
