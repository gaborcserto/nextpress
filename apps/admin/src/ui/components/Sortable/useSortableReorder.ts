import { type KeyboardEvent } from "react";

import {
  sortableHandleId,
  type SortableHandleProps,
  type SortableReorderOptions,
} from "./sortable-types";
import { useSortablePointer } from "./use-sortable-pointer";
import { useSortableProjection } from "./use-sortable-projection";

export { sortableHandleId } from "./sortable-types";
export type { SortableHandleProps, SortablePointer } from "./sortable-types";

/**
 * Pointer-drag reordering shared by the Menus tree and the homepage selections. The handle starts a
 * drag and captures the pointer; the rows around the placeholder animate into their new positions;
 * Escape or a pointer cancel drops the drag without committing it.
 */
export function useSortableReorder<Target>(
  options: SortableReorderOptions<Target>,
) {
  const { disabled, order, isSameTarget } = options;
  const projection = useSortableProjection(isSameTarget, order.join("\n"));
  const pointer = useSortablePointer({
    disabled,
    projection,
    restingTarget: options.restingTarget,
    projectTarget: options.projectTarget,
    commit: options.commit,
    onStart: options.onStart,
  });
  const { drag, reset } = pointer;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, id: string) {
    if (event.key === "Escape" && drag) {
      reset();

      return;
    }

    if (drag || disabled || !options.onKeyboardMove) {
      return;
    }

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      options.onKeyboardMove(id, event.key === "ArrowUp" ? -1 : 1);
    }
  }

  return {
    drag,
    target: projection.target,
    placeholderIndex:
      drag && projection.target
        ? options.placeholderIndex(projection.target)
        : -1,
    /** Handle props for the element that starts the drag; it keeps pointer capture while dragging. */
    getHandleProps(id: string): SortableHandleProps {
      return {
        id: sortableHandleId(id),
        onPointerDown: (event) => pointer.begin(event, id),
        onPointerMove: pointer.update,
        onPointerUp: pointer.end,
        onPointerCancel: () => reset(),
        onKeyDown: (event) => handleKeyDown(event, id),
      };
    },
  };
}
