import { AdminAsyncButton, LinkButton } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

type UserEditActionsProps = {
  canSave: boolean;
  saving: boolean;
  translate: AdminTranslate;
};

// Back to the list, and save for the role form submitted in the body.
export function UserEditActions({
  canSave,
  saving,
  translate,
}: UserEditActionsProps) {
  return (
    <>
      <LinkButton href="/admin/users" variant="ghost">
        {translate("users.backToUsers")}
      </LinkButton>
      <AdminAsyncButton
        type="submit"
        form="edit-user"
        color="primary"
        loading={saving}
        disabled={!canSave || saving}
      >
        {translate("general.actions.save")}
      </AdminAsyncButton>
    </>
  );
}
