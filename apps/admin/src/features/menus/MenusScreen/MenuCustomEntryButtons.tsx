import { FaLink, FaPlus } from "react-icons/fa";

import { AdminButton } from "@/ui/primitives";

import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuCustomEntryButtonsProps = {
  full: boolean;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Adds an empty custom link or a group heading; both are edited in the menu tree.
export function MenuCustomEntryButtons({
  full,
  edits,
  translate,
}: MenuCustomEntryButtonsProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <AdminButton
        id="menu-add-item"
        type="button"
        variant="outline"
        color="primary"
        size="md"
        fullWidth
        disabled={full}
        onClick={() => edits.addItems("external", [{ label: "", value: "" }])}
      >
        <FaLink aria-hidden="true" />
        {translate("menus.customLink")}
      </AdminButton>
      <AdminButton
        type="button"
        variant="outline"
        color="primary"
        size="md"
        fullWidth
        disabled={full}
        onClick={() =>
          edits.addItems("group", [
            { label: translate("menus.kind.group"), value: "" },
          ])
        }
      >
        <FaPlus aria-hidden="true" />
        {translate("menus.kind.group")}
      </AdminButton>
    </div>
  );
}
