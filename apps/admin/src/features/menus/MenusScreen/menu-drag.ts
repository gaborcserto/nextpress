import {
  menuIndentSize,
  projectMenuItemDrop,
  projectMenuItemMove,
} from "./menu-items";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { SortablePointer } from "@/ui/components/Sortable";

import type { MenuDropTarget } from "./menu-types";

// The position an item occupies when it is not being dragged, used as the drag origin.
export function restingMenuTarget(
  items: NavigationItemInput[],
  id: string,
): MenuDropTarget | null {
  const item = items.find((entry) => entry.id === id);

  if (!item) {
    return null;
  }

  const siblings = items.filter((entry) => entry.parentId === item.parentId);
  const siblingIndex = siblings.findIndex((entry) => entry.id === id);

  return projectMenuItemMove(
    items,
    id,
    item.parentId,
    siblings[siblingIndex + 1]?.id,
  );
}

// Horizontal pointer movement changes the requested depth in indent-sized steps;
// an item dragged deeper than the row it hovers becomes that row's child.
export function projectMenuDrop(
  items: NavigationItemInput[],
  id: string,
  pointer: SortablePointer,
): MenuDropTarget | null {
  const requestedDepth = Math.max(
    0,
    pointer.depth +
      Math.round((pointer.clientX - pointer.startX) / menuIndentSize),
  );
  const insideTargetId =
    pointer.hovered && requestedDepth > pointer.hovered.depth
      ? pointer.hovered.id
      : undefined;

  return projectMenuItemDrop({
    items,
    id,
    slotIndex: pointer.slotIndex,
    requestedDepth,
    insideTargetId,
  });
}

export function sameMenuTarget(current: MenuDropTarget, next: MenuDropTarget) {
  return (
    current.parentId === next.parentId &&
    current.beforeId === next.beforeId &&
    current.depth === next.depth
  );
}
