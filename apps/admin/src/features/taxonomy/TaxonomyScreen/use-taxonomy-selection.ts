import { useState } from "react";

import type { TagUsageRow } from "./TaxonomyScreen.types";

// Selection applies only to rows still on screen after a reload.
export function useTaxonomySelection(items: TagUsageRow[]) {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const visibleIds = new Set(items.map(({ id }) => id));
  const selected = selectedIds.filter((id) => visibleIds.has(id));

  function toggle(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    );
  }

  return {
    selected,
    allSelected: items.length > 0 && selected.length === items.length,
    toggle,
    toggleAll(checked: boolean) {
      setSelectedIds(checked ? items.map(({ id }) => id) : []);
    },
    clear: () => setSelectedIds([]),
  };
}

export type TaxonomySelection = ReturnType<typeof useTaxonomySelection>;
