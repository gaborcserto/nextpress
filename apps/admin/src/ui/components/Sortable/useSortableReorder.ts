import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

export type SortableDrag = {
  id: string;
  x: number;
  y: number;
  startX: number;
  width: number;
  height: number;
  /** Nesting level of the dragged row; zero for flat lists. */
  depth: number;
};

/** Pointer position, with the row geometry it is projected onto. The dragged row is never counted. */
export type SortablePointer = {
  id: string;
  clientX: number;
  startX: number;
  depth: number;
  /** Number of other rows above the pointer. */
  slotIndex: number;
  /** The other row under the pointer, if any. */
  hovered?: { id: string; depth: number };
};

type SortableReorderOptions<Target> = {
  disabled: boolean;
  /** Ids in display order. A change replays the transition for rows that moved. */
  order: readonly string[];
  /** Target that leaves the row where it is, or null when the row cannot be dragged. */
  restingTarget: (id: string) => Target | null;
  /** Maps the pointer onto a drop target, or null when the pointer does not change the drop. */
  projectTarget: (pointer: SortablePointer) => Target | null;
  isSameTarget: (current: Target, next: Target) => boolean;
  /** Display index, counting every row including the dragged one, where the drop placeholder sits. */
  placeholderIndex: (target: Target) => number;
  /** Applies a completed drag. Not called when the pointer is released without a target. */
  commit: (id: string, target: Target) => void;
  onStart?: (id: string) => void;
  /** Keyboard reordering: moves the row one place up (-1) or down (1) without a pointer. */
  onKeyboardMove?: (id: string, direction: -1 | 1) => void;
};

export type SortableHandleProps = {
  id: string;
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/** Stable id of a row's drag handle; callers use it to restore focus after a keyboard move. */
export function sortableHandleId(id: string) {
  return `sortable-handle-${id}`;
}

/** Rows must carry `data-sortable-id` and `data-sortable-depth`, and sit directly in a `data-sortable-list`. */
function rowsIn(list: HTMLElement) {
  return Array.from(
    list.querySelectorAll<HTMLElement>(":scope > [data-sortable-id]"),
  );
}

/**
 * Pointer-drag reordering shared by the Menus tree and the homepage selections. The handle starts a
 * drag and captures the pointer; the rows around the placeholder animate into their new positions;
 * Escape or a pointer cancel drops the drag without committing it.
 */
export function useSortableReorder<Target>(
  options: SortableReorderOptions<Target>,
) {
  const { disabled, order, isSameTarget } = options;
  const [drag, setDrag] = useState<SortableDrag | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const targetRef = useRef<Target | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const previousPositions = useRef<Map<string, DOMRect> | null>(null);
  const orderKey = order.join("\n");

  function capturePositions() {
    const list = listRef.current;

    previousPositions.current = list
      ? new Map(
          rowsIn(list).map((row) => [
            row.dataset.sortableId ?? "",
            row.getBoundingClientRect(),
          ]),
        )
      : null;
  }

  function setProjection(next: Target | null) {
    const current = targetRef.current;

    if (
      (current === null && next === null) ||
      (current !== null && next !== null && isSameTarget(current, next))
    ) {
      return;
    }

    capturePositions();
    targetRef.current = next;
    setTarget(next);
  }

  function reset() {
    setDrag(null);
    setProjection(null);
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
    listRef.current = list;
    setProjection(resting);
    const bounds = row.getBoundingClientRect();

    setDrag({
      id,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      width: Math.min(bounds.width, window.innerWidth - 16),
      height: bounds.height,
      depth: Number(row.dataset.sortableDepth ?? 0),
    });
    options.onStart?.(id);
  }

  function update(event: ReactPointerEvent<HTMLElement>) {
    const list = listRef.current;

    if (!drag || !list) {
      return;
    }

    setDrag({ ...drag, x: event.clientX, y: event.clientY });
    const rows = rowsIn(list).filter(
      (row) => row.dataset.sortableId !== drag.id,
    );
    const hoveredRow = rows.find((row) => {
      const bounds = row.getBoundingClientRect();

      return event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    });
    const slotIndex = rows.findIndex((row) => {
      const bounds = row.getBoundingClientRect();

      return event.clientY < bounds.top + bounds.height / 2;
    });
    const next = options.projectTarget({
      id: drag.id,
      clientX: event.clientX,
      startX: drag.startX,
      depth: drag.depth,
      slotIndex: slotIndex < 0 ? rows.length : slotIndex,
      hovered: hoveredRow
        ? {
            id: hoveredRow.dataset.sortableId ?? "",
            depth: Number(hoveredRow.dataset.sortableDepth ?? -1),
          }
        : undefined,
    });

    if (next) {
      setProjection(next);
    }
  }

  function end(event: ReactPointerEvent<HTMLElement>) {
    event.preventDefault();
    const current = targetRef.current;

    if (drag && current) {
      capturePositions();
      options.commit(drag.id, current);
    }

    reset();
  }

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

  useLayoutEffect(() => {
    const previous = previousPositions.current;
    const list = listRef.current;

    previousPositions.current = null;

    if (
      !previous ||
      !list ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    for (const row of rowsIn(list)) {
      const before = previous.get(row.dataset.sortableId ?? "");

      if (!before) {
        continue;
      }

      const after = row.getBoundingClientRect();
      const x = before.left - after.left;
      const y = before.top - after.top;

      if (x || y) {
        row.animate(
          [
            { transform: `translate(${x}px, ${y}px)` },
            { transform: "translate(0, 0)" },
          ],
          { duration: 180, easing: "ease-out" },
        );
      }
    }
  }, [orderKey, target]);

  return {
    drag,
    target,
    placeholderIndex: drag && target ? options.placeholderIndex(target) : -1,
    /** Handle props for the element that starts the drag; it keeps pointer capture while dragging. */
    getHandleProps(id: string): SortableHandleProps {
      return {
        id: sortableHandleId(id),
        onPointerDown: (event: ReactPointerEvent<HTMLElement>) =>
          begin(event, id),
        onPointerMove: update,
        onPointerUp: end,
        onPointerCancel: () => reset(),
        onKeyDown: (event: KeyboardEvent<HTMLElement>) =>
          handleKeyDown(event, id),
      };
    },
  };
}
