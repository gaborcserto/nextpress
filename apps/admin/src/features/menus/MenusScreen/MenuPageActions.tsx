import { FaFloppyDisk, FaXmark } from "react-icons/fa6";

import { AdminAsyncButton, AdminButton } from "@/ui/primitives";

import type { MenuTranslate } from "./menu-types";

type MenuPageActionsProps = {
  dirty: boolean;
  busy: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
  translate: MenuTranslate;
};

// Discard and save for the open menu; both stay disabled until the draft differs.
export function MenuPageActions({
  dirty,
  busy,
  saving,
  onCancel,
  onSave,
  translate,
}: MenuPageActionsProps) {
  return (
    <>
      <AdminButton variant="ghost" disabled={busy || !dirty} onClick={onCancel}>
        <FaXmark aria-hidden="true" />
        {translate("general.actions.cancel")}
      </AdminButton>
      <AdminAsyncButton
        color="primary"
        icon={FaFloppyDisk}
        disabled={busy || !dirty}
        loading={saving}
        onClick={onSave}
      >
        {translate("general.actions.save")}
      </AdminAsyncButton>
    </>
  );
}
