import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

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

export type SortableReorderOptions<Target> = {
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
