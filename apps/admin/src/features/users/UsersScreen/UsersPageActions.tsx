import { FaPlus } from "react-icons/fa";

import { ListActionBar } from "@/ui/components/DataList/ListActionBar";
import { AdminButton } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

type UsersPageActionsProps = {
  showTotal: boolean;
  total: number;
  onAdd: () => void;
  translate: AdminTranslate;
};

// The account count and the entry point to create a user.
export function UsersPageActions({
  showTotal,
  total,
  onAdd,
  translate,
}: UsersPageActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {showTotal && (
        <ListActionBar
          total={total}
          itemLabel={translate("users.title").toLowerCase()}
          selectedCount={0}
          onClearAction={() => {}}
        />
      )}
      <AdminButton type="button" color="primary" icon={FaPlus} onClick={onAdd}>
        {translate("users.add")}
      </AdminButton>
    </div>
  );
}
