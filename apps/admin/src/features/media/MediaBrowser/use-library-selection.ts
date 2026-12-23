import { useState } from "react";

/** Multi-select of library items, used to move several files to a folder at once. */
export function useLibrarySelection(
  onSelectionModeChange?: (active: boolean) => void,
) {
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moveError, setMoveError] = useState(false);
  const [selectionLimitReached, setSelectionLimitReached] = useState(false);

  function toggleSelectMode() {
    onSelectionModeChange?.(!selectMode);
    setSelectMode((mode) => !mode);
    setSelectedIds([]);
    setSelectionLimitReached(false);
    setMoveError(false);
  }

  /** Adds or removes an item; once the limit is reached the item is ignored and the limit message shows. */
  function toggleSelectedAsset(id: string) {
    setSelectedIds((ids) => {
      if (ids.includes(id)) {
        return ids.filter((selectedId) => selectedId !== id);
      }

      if (ids.length >= 100) {
        setSelectionLimitReached(true);

        return ids;
      }

      return [...ids, id];
    });
  }

  return {
    selectMode,
    selectedIds,
    setSelectedIds,
    moveError,
    setMoveError,
    selectionLimitReached,
    setSelectionLimitReached,
    toggleSelectMode,
    toggleSelectedAsset,
  };
}

export type LibrarySelection = ReturnType<typeof useLibrarySelection>;
