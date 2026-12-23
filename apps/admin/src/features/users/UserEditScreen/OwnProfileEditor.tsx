import { DisplayNameForm } from "@/features/profile/DisplayNameForm";
import { AdminAsyncButton } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserRow } from "../UsersScreen/UsersScreen.types";

type OwnProfileEditorProps = {
  user: UserRow;
  savingProfile: boolean;
  onSavingChange: (saving: boolean) => void;
  onNameSaved: (name: string) => void;
  translate: AdminTranslate;
};

// Shown only on the signed-in user's own account; it reuses the profile name form.
export function OwnProfileEditor({
  user,
  savingProfile,
  onSavingChange,
  onNameSaved,
  translate,
}: OwnProfileEditorProps) {
  return (
    <div className="mt-4 grid justify-items-start gap-2">
      <DisplayNameForm
        key={user.id}
        initialName={user.name ?? ""}
        onSavingChangeAction={onSavingChange}
        onSavedAction={onNameSaved}
      />
      <AdminAsyncButton
        type="submit"
        form="admin-profile-form"
        variant="outline"
        loading={savingProfile}
      >
        {translate("users.saveDisplayName")}
      </AdminAsyncButton>
    </div>
  );
}
