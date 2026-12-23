import { useEffect, useRef } from "react";

/**
 * The header checkbox shows the indeterminate state when some, but not all, rows are selected. The DOM
 * property has no attribute equivalent, so the ref owns the sync.
 */
export function useSelectAllCheckbox(someSelected: boolean) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  return ref;
}
