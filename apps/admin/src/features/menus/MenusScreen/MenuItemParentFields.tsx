import {
  maxMenuDepth,
  type NavigationItemInput,
} from "@nextpress/shared/api-contracts";

import { Select, Toggle } from "@/ui/primitives";

import { ancestors } from "./menu-items";
import styles from "./MenusScreen.module.css";

import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemParentFieldsProps = {
  item: NavigationItemInput;
  items: NavigationItemInput[];
  parents: NavigationItemInput[];
  subtreeDepth: number;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Offers only parents that keep the whole subtree within the maximum menu depth.
export function MenuItemParentFields({
  item,
  items,
  parents,
  subtreeDepth,
  edits,
  translate,
}: MenuItemParentFieldsProps) {
  const isGroup = item.kind === "group";

  return (
    <div
      className={`sm:col-span-2 ${
        isGroup
          ? "grid min-w-0 grid-cols-1 gap-3"
          : `grid min-w-0 grid-cols-1 gap-3 ${styles.parentOptionsWithToggle}`
      }`}
    >
      <Select
        label={translate("menus.parentItem")}
        id={`menu-parent-${item.id}`}
        fullWidth
        value={item.parentId ?? ""}
        options={[
          { value: "", label: translate("menus.topLevel") },
          ...parents
            .filter(
              (parent) =>
                ancestors(parent, items).length + subtreeDepth < maxMenuDepth,
            )
            .map((parent) => ({
              value: parent.id,
              label:
                parent.label || parent.value || translate("menus.untitledItem"),
            })),
        ]}
        onChangeAction={(value) => edits.changeParent(item, value)}
      />
      {!isGroup && (
        <Toggle
          checked={item.newTab}
          color="primary"
          onChangeAction={(newTab) => edits.patchItem(item.id, { newTab })}
          size="sm"
          inlineLabel={translate("menus.openInNewTab")}
        />
      )}
    </div>
  );
}
