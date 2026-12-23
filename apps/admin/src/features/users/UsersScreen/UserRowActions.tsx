import { RowActionButtons } from "@/ui/components/RowActionsMenu";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserRow as UserRecord } from "./UsersScreen.types";

type UserRowActionsProps = {
  user: UserRecord;
  deleting: boolean;
  onEdit: (id: string) => void;
  onDelete: (user: UserRecord) => void;
  translate: AdminTranslate;
};

// Edit opens the account page; delete asks for confirmation first.
export function UserRowActions({
  user,
  deleting,
  onEdit,
  onDelete,
  translate,
}: UserRowActionsProps) {
  return (
    <RowActionButtons
      label={translate("general.actionsHeading")}
      actions={[
        {
          key: "edit",
          label: translate("users.editNamed", {
            name: user.name ?? user.email ?? translate("users.unnamed"),
          }),
          onSelectAction: () => onEdit(user.id),
        },
        {
          key: "delete",
          label: translate("users.delete"),
          danger: true,
          disabled: deleting,
          onSelectAction: () => onDelete(user),
        },
      ]}
    />
  );
}
