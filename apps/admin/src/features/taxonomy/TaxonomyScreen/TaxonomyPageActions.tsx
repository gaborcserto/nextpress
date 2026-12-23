import { FaPlus } from "react-icons/fa";

import { ListActionBar } from "@/ui/components/DataList/ListActionBar";
import { AdminButton } from "@/ui/primitives";

import type { useTaxonomyCreate } from "./use-taxonomy-create";
import type { useTaxonomyDelete } from "./use-taxonomy-delete";
import type { TaxonomyList } from "./use-taxonomy-list";
import type { TaxonomySelection } from "./use-taxonomy-selection";

type TaxonomyPageActionsProps = {
  list: TaxonomyList;
  selection: TaxonomySelection;
  remove: ReturnType<typeof useTaxonomyDelete>;
  create: ReturnType<typeof useTaxonomyCreate>;
};

// Bulk actions for the current selection, and the entry point to create a new item.
export function TaxonomyPageActions({
  list,
  selection,
  remove,
  create,
}: TaxonomyPageActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <ListActionBar
        total={list.pagination.metadata?.total ?? list.items.length}
        itemLabel={list.listLabel}
        selectedCount={selection.selected.length}
        onClearAction={selection.clear}
        onDeleteAction={() => remove.askBulkDelete(selection.selected)}
      />
      <AdminButton
        aria-label={list.createLabel}
        icon={FaPlus}
        color="primary"
        onClick={create.openDialog}
      >
        {list.createLabel}
      </AdminButton>
    </div>
  );
}
