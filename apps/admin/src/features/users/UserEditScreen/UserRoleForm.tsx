import { ROLES, roleMessageKeys } from "@/lib/auth/roles";
import { Alert, Select } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

type UserRoleFormProps = {
  role: string;
  saving: boolean;
  failed: boolean;
  saved: boolean;
  onChoose: (value: string) => void;
  onSave: () => void;
  translate: AdminTranslate;
};

// The role selector; submitting it saves, and the outcome is announced below.
export function UserRoleForm({
  role,
  saving,
  failed,
  saved,
  onChoose,
  onSave,
  translate,
}: UserRoleFormProps) {
  return (
    <form
      id="edit-user"
      className="mt-4 grid max-w-sm gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Select
        label={translate("users.role")}
        value={role}
        options={ROLES.map((candidate) => ({
          value: candidate,
          label: translate(roleMessageKeys[candidate]),
        }))}
        disabled={saving}
        onChangeAction={onChoose}
      />
      {failed && (
        <Alert status="error" message={translate("users.roleSaveError")} />
      )}
      {saved && <p role="status">{translate("users.roleSaved")}</p>}
    </form>
  );
}
