import { useId, useState } from "react";

import type { RefObject } from "react";

/** Query, dropdown and active-option state of the combobox, with the input it focuses. */
export function useTagSearchState(
  inputRef: RefObject<HTMLInputElement | null>,
): {
  query: string;
  setQuery: (query: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  activeIndex: number | null;
  setActiveIndex: (index: number | null) => void;
  listboxId: string;
  closeOptions: () => void;
  resetSearch: () => void;
} {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const listboxId = useId();

  function closeOptions() {
    setOpen(false);
    setActiveIndex(null);
  }

  function resetSearch() {
    setQuery("");
    closeOptions();
    inputRef.current?.focus();
  }

  return {
    query,
    setQuery,
    open,
    setOpen,
    activeIndex,
    setActiveIndex,
    listboxId,
    closeOptions,
    resetSearch,
  };
}
