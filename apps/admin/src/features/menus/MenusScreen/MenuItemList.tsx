import { Fragment } from "react";

import {
  SortableDragPreview,
  SortableDropPlaceholder,
} from "@/ui/components/Sortable";

import { flattenMenuItems, menuIndentSize } from "./menu-items";
import { menuItemRowContext } from "./menu-row-presentation";
import { MenuItemRow } from "./MenuItemRow";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination, MenuTaxonomy } from "./menu-destinations";
import type { MenuSortable, MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemListProps = {
  items: NavigationItemInput[];
  destinations: MenuDestination[];
  taxonomies: MenuTaxonomy[];
  sortable: MenuSortable;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// The ordered, indented list of the menu tree. The drop placeholder is inserted at
// the projected slot while a drag is in progress, and the dragged item follows the pointer.
export function MenuItemList({
  items,
  destinations,
  taxonomies,
  sortable,
  edits,
  translate,
}: MenuItemListProps) {
  const orderedItems = flattenMenuItems(items);

  if (!orderedItems.length) {
    return null;
  }

  const { placeholderIndex, drag, target } = sortable;
  const dragged = items.find(({ id }) => id === drag?.id);

  return (
    <>
      <ul className="space-y-3" data-sortable-list>
        {orderedItems.map(({ item, depth }, rowIndex) => (
          <Fragment key={item.id}>
            {placeholderIndex === rowIndex && (
              <MenuDropPlaceholder drag={drag} target={target} />
            )}
            <MenuItemRow
              item={item}
              depth={depth}
              items={items}
              context={menuItemRowContext({
                item,
                items,
                destinations,
                taxonomies,
                translate,
              })}
              destinations={destinations}
              sortable={sortable}
              edits={edits}
              translate={translate}
            />
          </Fragment>
        ))}
        {placeholderIndex === orderedItems.length && (
          <MenuDropPlaceholder drag={drag} target={target} />
        )}
      </ul>
      {drag && (
        <SortableDragPreview
          drag={drag}
          label={dragged?.label || translate("menus.menuItem")}
        />
      )}
    </>
  );
}

// Shown only while a drag projects a slot; the depth follows the projected target.
function MenuDropPlaceholder({
  drag,
  target,
}: Pick<MenuSortable, "drag" | "target">) {
  if (!drag || !target) {
    return null;
  }

  return (
    <SortableDropPlaceholder
      height={drag.height}
      depth={target.depth}
      indent={menuIndentSize}
    />
  );
}
