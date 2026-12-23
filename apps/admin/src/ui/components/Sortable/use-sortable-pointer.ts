import { useState, type PointerEvent as ReactPointerEvent } from "react";

import { rowsIn, slotAt } from "./sortable-dom";

import type { SortableDrag, SortablePointer } from "./sortable-types";
import type { SortableProjection } from "./use-sortable-projection";

type PointerOptions<Target> = {
  disabled: boolean;
  projection: SortableProjection<Target>;
  restingTarget: (id: string) => Target | null;
  projectTarget: (pointer: SortablePointer) => Target | null;
  commit: (id: string, target: Target) => void;
  onStart?: (id: string) => void;
};

function dragFromRow(
  id: string,
  event: ReactPointerEvent<HTMLElement>,
  row: HTMLElement,
): SortableDrag {
  const bounds = row.getBoundingClientRect();

  return {
    id,
    x: event.clientX,
    y: event.clientY,
    startX: event.clientX,
    width: Math.min(bounds.width, window.innerWidth - 16),
    height: bounds.height,
    depth: Number(row.dataset.sortableDepth ?? 0),
  };
}

// The pointer position in the list, measured against the rows around the dragged one.
function pointerFor(
  drag: SortableDrag,
  list: HTMLElement,
  event: ReactPointerEvent<HTMLElement>,
): SortablePointer {
  const rows = rowsIn(list).filter((row) => row.dataset.sortableId !== drag.id);
  const { slotIndex, hovered } = slotAt(rows, event.clientY);

  return {
    id: drag.id,
    clientX: event.clientX,
    startX: drag.startX,
    depth: drag.depth,
    slotIndex,
    hovered,
  };
}

// The pointer drag: a handle starts it and captures the pointer, moves project a target,
// and release commits it. Escape or a cancelled pointer drops the drag uncommitted.
export function useSortablePointer<Target>(options: PointerOptions<Target>) {
  const { disabled, projection } = options;
  const [drag, setDrag] = useState<SortableDrag | null>(null);

  function reset() {
    setDrag(null);
    projection.setProjection(null);
  }

  function begin(event: ReactPointerEvent<HTMLElement>, id: string) {
    if (disabled || event.button !== 0) {
      return;
    }

    const row = event.currentTarget.closest<HTMLElement>("[data-sortable-id]");
    const list = event.currentTarget.closest<HTMLElement>(
      "[data-sortable-list]",
    );
    const resting = options.restingTarget(id);

    if (!row || !list || !resting) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    projection.attachList(list);
    projection.setProjection(resting);
    setDrag(dragFromRow(id, event, row));
    options.onStart?.(id);
  }

  function update(event: ReactPointerEvent<HTMLElement>) {
    const list = projection.listRef.current;

    if (!drag || !list) {
      return;
    }

    setDrag({ ...drag, x: event.clientX, y: event.clientY });
    const next = options.projectTarget(pointerFor(drag, list, event));

    if (next) {
      projection.setProjection(next);
    }
  }

  function end(event: ReactPointerEvent<HTMLElement>) {
    event.preventDefault();
    const current = projection.targetRef.current;

    if (drag && current) {
      projection.capturePositions();
      options.commit(drag.id, current);
    }

    reset();
  }

  return { drag, begin, update, end, reset };
}
