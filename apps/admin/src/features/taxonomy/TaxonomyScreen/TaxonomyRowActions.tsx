import { RowActionButtons } from "@/ui/components/RowActionsMenu";

import type { TagUsageRow, TaxonomyTranslate } from "./TaxonomyScreen.types";

type TaxonomyRowActionsProps = {
  tag: TagUsageRow;
  deleting: boolean;
  onEdit: (tag: TagUsageRow) => void;
  onDelete: (tag: TagUsageRow) => void;
  translate: TaxonomyTranslate;
};

// Edit and delete for one row. Deletion is disabled while another delete is in flight.
export function TaxonomyRowActions({
  tag,
  deleting,
  onEdit,
  onDelete,
  translate,
}: TaxonomyRowActionsProps) {
  return (
    <RowActionButtons
      label={translate("content.rowActions", { title: tag.name })}
      actions={[
        {
          key: "edit",
          label: translate("general.actions.edit"),
          onSelectAction: () => onEdit(tag),
        },
        {
          key: "delete",
          label: translate("general.actions.delete"),
          danger: true,
          disabled: deleting,
          onSelectAction: () => onDelete(tag),
        },
      ]}
    />
  );
}
