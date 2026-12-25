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
          disabled={settings.loading || !!settings.loadError}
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
