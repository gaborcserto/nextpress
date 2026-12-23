import { useState } from "react";

import type { ContentListItem } from "./ContentList.types";

/** Row selection for the list. Only rows still on screen count, so a reload drops stale ids. */
export function useContentSelection(items: readonly ContentListItem[]) {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const visibleIds = new Set(items.map(({ id }) => id));
  const selected = selectedIds.filter((id) => visibleIds.has(id));
  const allSelected = items.length > 0 && selected.length === items.length;

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    );
  }

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? items.map(({ id }) => id) : []);
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  return {
    selected,
    allSelected,
    toggleRow,
    toggleAll,
    clearSelection,
  };
}

export type ContentSelection = ReturnType<typeof useContentSelection>;
