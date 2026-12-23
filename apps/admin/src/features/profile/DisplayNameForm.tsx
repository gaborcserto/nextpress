import { MAX_DISPLAY_NAME_LENGTH } from "@nextpress/shared/auth-policy";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert, Input } from "@/ui/primitives";

import { useDisplayNameSave } from "./use-display-name-save";

export function DisplayNameForm({
  initialName,
  onSavingChangeAction,
  onSavedAction,
}: {
  initialName: string;
  onSavingChangeAction: (saving: boolean) => void;
  onSavedAction?: (name: string) => void;
}) {
  const translate = useTranslations();
  const profile = useDisplayNameSave({
    initialName,
    onSavingChangeAction,
    onSavedAction,
  });

  return (
    <form
      id="admin-profile-form"
      className="w-full max-w-sm min-w-0 space-y-4"
      onSubmit={(event) => void profile.saveProfile(event)}
    >
      <Input
        autoComplete="nickname"
        disabled={profile.saving}
        error={
          profile.invalidName ? translate("profile.invalidName") : undefined
        }
        label={translate("profile.displayName")}
        maxLength={MAX_DISPLAY_NAME_LENGTH}
        onChange={(event) => profile.changeName(event.target.value)}
        value={profile.name}
      />
      <Alert
        status="error"
        message={profile.saveError ? translate("profile.saveError") : null}
      />
      <p role="status" className="text-sm text-(--status-success-text)">
        {profile.saved ? translate("profile.saved") : ""}
      </p>
    </form>
  );
}
