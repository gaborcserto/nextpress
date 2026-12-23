import { useEffect, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { sortableHandleId, useSortableReorder } from "@/ui/components/Sortable";

import {
  addSelection,
  moveSelection,
  removeSelection,
} from "../homepage-selection";

import type { ReorderTarget, SelectorOption } from "./selector-model";

type SearchFn = (
  query: string,
  signal: AbortSignal,
) => Promise<SelectorOption[]>;

/** Debounced search for the available column; only the query drives refetching. */
export function useSelectorSearch(search: SearchFn) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SelectorOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      setSearchError(false);
      search(query.trim(), controller.signal)
        .then((options) => {
          if (!controller.signal.aborted) {
            setResults(options);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // The search function is stable per screen; only the query drives refetching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return { query, setQuery, results, searching, searchError };
}

export type SelectorSearchState = ReturnType<typeof useSelectorSearch>;

/** Adds options in order until the limit; options that do not fit are counted as skipped. */
function addOptions(
  ids: readonly string[],
  options: readonly SelectorOption[],
  max: number,
) {
  let next = [...ids];
  const added: SelectorOption[] = [];
  let skipped = 0;

  for (const option of options) {
    const result = addSelection(next, option.id, max);

    if (result.ok) {
      next = result.ids;
      added.push(option);
    } else {
      skipped += 1;
    }
  }

  return { ids: next, added, skipped };
}

type SelectionContext = {
  ids: readonly string[];
  max: number;
  onChange: (ids: string[]) => void;
  announce: (message: string) => void;
};

function usePickedOptions({ ids, max, onChange, announce }: SelectionContext) {
  const translate = useTranslations();
  const [picked, setPicked] = useState<SelectorOption[]>([]);
  const [notice, setNotice] = useState("");

  function togglePick(option: SelectorOption, checked: boolean) {
    setNotice("");
    setPicked((current) =>
      checked
        ? [...current.filter(({ id }) => id !== option.id), option]
        : current.filter(({ id }) => id !== option.id),
    );
  }

  function addPicked() {
    const result = addOptions(ids, picked, max);

    if (result.added.length > 0) {
      onChange(result.ids);
      announce(
        translate("homepage.selection.addedCount", {
          count: result.added.length,
        }),
      );
    }

    setPicked([]);
    setNotice(
      result.skipped > 0
        ? translate("homepage.picker.limitReached", { count: max })
        : "",
    );
  }

  return { picked, notice, togglePick, addPicked };
}

type OrderContext = Omit<SelectionContext, "max"> & {
  disabled: boolean;
  labelFor: (id: string) => string;
};

function useSelectionOrder({
  ids,
  disabled,
  labelFor,
  onChange,
  announce,
}: OrderContext) {
  const translate = useTranslations();
  const focusAfterRender = useRef<string | null>(null);

  function remove(id: string) {
    const title = labelFor(id);
    const index = ids.indexOf(id);

    focusAfterRender.current = ids[index + 1] ?? ids[index - 1] ?? null;
    onChange(removeSelection(ids, id));
    announce(translate("homepage.selection.removed", { label: title }));
  }

  function move(from: number, to: number) {
    const next = moveSelection(ids, from, to);

    if (next.join("\n") === ids.join("\n")) {
      return;
    }

    focusAfterRender.current = ids[from] ?? null;
    onChange(next);
    announce(
      translate("homepage.selection.moved", {
        label: labelFor(ids[from] ?? ""),
        position: to + 1,
        count: ids.length,
      }),
    );
  }

  useEffect(() => {
    const id = focusAfterRender.current;

    if (id) {
      focusAfterRender.current = null;
      document.getElementById(sortableHandleId(id))?.focus();
    }
  }, [ids]);

  const sortable = useSelectorSortable({ ids, disabled, move });

  return { remove, sortable };
}

type HomepageSelectionInput = {
  ids: readonly string[];
  selected: readonly SelectorOption[];
  max: number;
  disabled: boolean;
  onChange: (ids: string[]) => void;
};

/** Pointer and keyboard reordering of the selected list, committed through the same move as the buttons. */
function useSelectorSortable({
  ids,
  disabled,
  move,
}: {
  ids: readonly string[];
  disabled: boolean;
  move: (from: number, to: number) => void;
}) {
  const sortable = useSortableReorder<ReorderTarget>({
    disabled,
    order: ids,
    onKeyboardMove: (id, direction) => {
      const index = ids.indexOf(id);

      if (index + direction >= 0 && index + direction < ids.length) {
        move(index, index + direction);
      }
    },
    restingTarget: (id) => {
      const from = ids.indexOf(id);

      return from < 0 ? null : { from, index: from };
    },
    projectTarget: ({ id, slotIndex }) => ({
      from: ids.indexOf(id),
      index: Math.min(slotIndex, ids.length - 1),
    }),
    isSameTarget: (current, next) =>
      current.from === next.from && current.index === next.index,
    placeholderIndex: ({ from, index }) => (index < from ? index : index + 1),
    commit: (_id, target) => move(target.from, target.index),
  });

  return sortable;
}

/** Selection, ordering and announcements for one picker; the view reads this state only. */
export function useHomepageSelection({
  ids,
  selected,
  max,
  disabled,
  onChange,
}: HomepageSelectionInput) {
  const translate = useTranslations();
  const [announcement, setAnnouncement] = useState("");
  const selectedById = new Map(selected.map((option) => [option.id, option]));

  const labelFor = (id: string) =>
    selectedById.get(id)?.label ??
    translate("homepage.selection.unavailableStory");

  const announce = (message: string) => setAnnouncement(message);

  const picking = usePickedOptions({ ids, max, onChange, announce });
  const ordering = useSelectionOrder({
    ids,
    disabled,
    labelFor,
    onChange,
    announce,
  });

  return { ...picking, ...ordering, announcement, selectedById, labelFor };
}

export type HomepageSelection = ReturnType<typeof useHomepageSelection>;
