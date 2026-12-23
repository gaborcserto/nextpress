import { DataListLoading } from "@/ui/components/DataList";
import { AdminButton, Alert } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import type { SettingsScreenState, SettingsText } from "./SettingsScreen.types";

type SettingsLoadStateProps = {
  loading: boolean;
  loadError: string | null;
  retry: SettingsScreenState["retry"];
  text: SettingsText;
};

// Shown until the settings have loaded once: a spinner while loading, otherwise a retry.
export function SettingsLoadState({
  loading,
  loadError,
  retry,
  text,
}: SettingsLoadStateProps) {
  if (loading) {
    return (
      <AdminPageLayout title={text("title")} workspace="settings">
        <DataListLoading label={text("title")} message={text("loading")} />
      </AdminPageLayout>
    );
  }

  return (
    <AdminPageLayout title={text("title")} workspace="settings">
      <Alert
        message={loadError ? text("loadError") : text("notLoaded")}
        status="error"
      />
      <AdminButton onClick={() => void retry()}>{text("retry")}</AdminButton>
    </AdminPageLayout>
  );
}
