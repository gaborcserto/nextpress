import { SortableRemoveButton, SortableRow } from "@/ui/components/Sortable";

import { menuIndentSize } from "./menu-items";
import { MenuItemExpansion } from "./MenuItemExpansion";
import { MenuItemHeader } from "./MenuItemHeader";
import styles from "./MenusScreen.module.css";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuItemRowContext } from "./menu-row-presentation";
import type { MenuSortable, MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemRowProps = {
  item: NavigationItemInput;
  depth: number;
  items: NavigationItemInput[];
  context: MenuItemRowContext;
  destinations: MenuDestination[];
  sortable: MenuSortable;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// One draggable menu item: the header names the item and offers visibility, and the
// expansion holds its status, fields and nesting controls.
export function MenuItemRow({
  item,
  depth,
  items,
  context,
  destinations,
  sortable,
  edits,
  translate,
}: MenuItemRowProps) {
  return (
    <SortableRow
      id={item.id}
      depth={depth}
      status={context.titleStatus}
      dragging={sortable.drag?.id === item.id}
      className={`${styles.menuItemRow} ${!item.visible ? styles.hiddenMenuItem : ""}`}
      disclosureClassName={styles.accordion}
      headerClassName={styles.accordionHeader}
      style={{
        marginInlineStart: `max(0px, ${depth} * var(--menu-indent, ${menuIndentSize}px))`,
      }}
      handleProps={sortable.getHandleProps(item.id)}
      handleLabel={translate("menus.dragMenuItemToReorder")}
      handleDescribedBy="menu-drag-instructions"
      remove={
        <SortableRemoveButton
          label={translate("menus.removeItem")}
          onRemove={() => edits.removeItem(item)}
        />
      }
      expansion={
        <MenuItemExpansion
          item={item}
          items={items}
          context={context}
          destinations={destinations}
          edits={edits}
          translate={translate}
        />
      }
    >
      <MenuItemHeader
        item={item}
        title={context.title}
        detail={context.rootLink ? item.value : undefined}
        edits={edits}
        translate={translate}
      />
    </SortableRow>
  );
}
