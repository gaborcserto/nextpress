import { FaIndent, FaOutdent } from "react-icons/fa";

import { AdminIconButton } from "@/ui/primitives/Buttons";

import { ancestors, moveMenuItem } from "./menu-items";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemNestingControlsProps = {
  item: NavigationItemInput;
  items: NavigationItemInput[];
  context: { index: number; siblings: NavigationItemInput[] };
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Indent nests an item under its previous sibling; outdent moves it up one level.
// The controls are shown only when either move is possible.
export function MenuItemNestingControls({
  item,
  items,
  context,
  edits,
  translate,
}: MenuItemNestingControlsProps) {
  const { index, siblings } = context;

  if (index === 0 && !item.parentId) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-(--surface-border) pt-3">
      {index > 0 && (
        <AdminIconButton
          type="button"
          icon={FaIndent}
          iconSize={14}
          variant="ghost"
          size="md"
          aria-label={translate("menus.indent")}
          title={translate("menus.indent")}
          onClick={() =>
            edits.applyMenuItems(
              moveMenuItem(items, item.id, siblings[index - 1].id),
            )
          }
        />
      )}
      {item.parentId && (
        <AdminIconButton
          type="button"
          icon={FaOutdent}
          iconSize={14}
          variant="ghost"
          size="md"
          aria-label={translate("menus.outdent")}
          title={translate("menus.outdent")}
          onClick={() =>
            edits.applyMenuItems(
              moveMenuItem(items, item.id, ancestors(item, items)[1] ?? null),
            )
          }
        />
      )}
    </div>
  );
}
