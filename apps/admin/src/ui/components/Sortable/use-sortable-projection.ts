import { useLayoutEffect, useRef, useState } from "react";

import { animateRowsFrom, captureRowPositions } from "./sortable-dom";

// The drop target being previewed. Each change records the current row positions so the
// rows that move can animate into place once the list re-renders.
export function useSortableProjection<Target>(
  isSameTarget: (current: Target, next: Target) => boolean,
  orderKey: string,
) {
  const [target, setTarget] = useState<Target | null>(null);
  const targetRef = useRef<Target | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const previousPositions = useRef<Map<string, DOMRect> | null>(null);

  function capturePositions() {
    previousPositions.current = captureRowPositions(listRef.current);
  }

  // The list is recorded when a drag starts; the row geometry is read from it on every move.
  function attachList(list: HTMLElement) {
    listRef.current = list;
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

  useLayoutEffect(() => {
    const previous = previousPositions.current;
    const list = listRef.current;

    previousPositions.current = null;

    if (previous && list) {
      animateRowsFrom(list, previous);
    }
  }, [orderKey, target]);

  return {
    target,
    targetRef,
    listRef,
    attachList,
    setProjection,
    capturePositions,
  };
}

export type SortableProjection<Target> = ReturnType<
  typeof useSortableProjection<Target>
>;
