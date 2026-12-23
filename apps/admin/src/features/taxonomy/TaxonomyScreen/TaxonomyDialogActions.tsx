import { FaSave, FaTimes } from "react-icons/fa";

import { AdminAsyncButton, AdminButton } from "@/ui/primitives";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";

type TaxonomyDialogActionsProps = {
  label: string;
  disabled: boolean;
  loading: boolean;
  onCancel: () => void;
  translate: TaxonomyTranslate;
};

// Cancel and submit for the tag and category dialogs.
export function TaxonomyDialogActions({
  label,
  disabled,
  loading,
  onCancel,
  translate,
}: TaxonomyDialogActionsProps) {
  return (
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      <AdminButton variant="ghost" onClick={onCancel}>
        <FaTimes aria-hidden="true" />
        {translate("general.actions.cancel")}
      </AdminButton>
      <AdminAsyncButton
        type="submit"
        color="primary"
        disabled={disabled}
        loading={loading}
        icon={FaSave}
      >
        {label}
      </AdminAsyncButton>
    </div>
  );
}
