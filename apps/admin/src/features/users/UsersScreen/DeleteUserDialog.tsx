import { ConfirmDialog } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";
import type { useConfirmDialog } from "@/ui/primitives";

type ConfirmPayload = { id: string; title: string };

type DeleteUserDialogProps = {
  confirm: ReturnType<typeof useConfirmDialog<ConfirmPayload>>;
  onConfirm: () => void;
  translate: AdminTranslate;
};

// Confirms removal of an account, naming it so the user can check the right row.
export function DeleteUserDialog({
  confirm,
  onConfirm,
  translate,
}: DeleteUserDialogProps) {
  return (
    <ConfirmDialog
      open={confirm.open}
      error={confirm.error}
      title={translate("users.deleteTitle")}
      confirmLabel={translate("general.actions.delete")}
      confirmColor="error"
      loading={confirm.pending}
      onCancelAction={confirm.hide}
      onConfirmAction={onConfirm}
    >
      {confirm.payload ? (
        <p>{translate("users.deleteNamed", { name: confirm.payload.title })}</p>
      ) : null}
    </ConfirmDialog>
  );
}
