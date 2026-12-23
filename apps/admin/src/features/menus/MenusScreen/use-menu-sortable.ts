import { useSortableReorder } from "@/ui/components/Sortable";

import {
  projectMenuDrop,
  restingMenuTarget,
  sameMenuTarget,
} from "./menu-drag";
import { menuDropPlaceholderIndex, flattenMenuItems } from "./menu-items";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDropTarget } from "./menu-types";

type SortableOptions = {
  items: NavigationItemInput[];
  busy: boolean;
  onStart: () => void;
  placeItem: (id: string, target: MenuDropTarget) => void;
  stepItem: (item: NavigationItemInput, direction: number) => void;
};

// Drag-and-drop for the menu tree; the keyboard fallback reuses the same
// sibling-step rule as the move buttons.
export function useMenuSortable({
  items,
  busy,
  onStart,
  placeItem,
  stepItem,
}: SortableOptions) {
  return useSortableReorder<MenuDropTarget>({
    disabled: busy,
    order: flattenMenuItems(items).map(({ item }) => item.id),
    restingTarget: (id) => restingMenuTarget(items, id),
    projectTarget: (pointer) => projectMenuDrop(items, pointer.id, pointer),
    isSameTarget: sameMenuTarget,
    placeholderIndex: (target) => menuDropPlaceholderIndex(items, target),
    commit: placeItem,
    onStart,
    onKeyboardMove: (id, direction) => {
      const item = items.find((entry) => entry.id === id);

      if (item) {
        stepItem(item, direction);
      }
    },
  });
}
