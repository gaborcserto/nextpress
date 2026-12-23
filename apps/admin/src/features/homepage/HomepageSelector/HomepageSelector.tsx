import { SortableDragPreview } from "@/ui/components/Sortable";

import styles from "./HomepageSelector.module.css";
import { SelectorAvailableColumn } from "./SelectorAvailableColumn";
import { SelectorSelectedColumn } from "./SelectorSelectedColumn";
import {
  useHomepageSelection,
  useSelectorSearch,
} from "./use-homepage-selector";

import type { SelectorKind, SelectorOption } from "./selector-model";

type HomepageSelectorProps = {
  /** Visible group name, also used to name the list for assistive technology. */
  label: string;
  kind: SelectorKind;
  ids: readonly string[];
  /** Labels for the selected ids; a missing id is shown as unavailable only once it is known to be gone. */
  selected: readonly SelectorOption[];
  max: number;
  search: (query: string, signal: AbortSignal) => Promise<SelectorOption[]>;
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

/**
 * Searchable, multi-select picker with an ordered selection, laid out like the Menus editor: the
 * available items on the left and the chosen order on the right. The left column stacks above the
 * right when the panel itself is too narrow, so the layout follows the editor width, not the viewport.
 * Reordering works by pointer drag on the handle and by keyboard through the move buttons.
 * Removing an item only changes the homepage; the story or category itself is untouched.
 */
export function HomepageSelector({
  label,
  kind,
  ids,
  selected,
  max,
  search,
  onChange,
  disabled = false,
}: HomepageSelectorProps) {
  const searchState = useSelectorSearch(search);
  const selection = useHomepageSelection({
    ids,
    selected,
    max,
    disabled,
    onChange,
  });
  const { drag } = selection.sortable;

  return (
    <div className={styles.picker}>
      <div className={styles.columns}>
        <SelectorAvailableColumn
          kind={kind}
          label={label}
          ids={ids}
          max={max}
          disabled={disabled}
          search={searchState}
          selection={selection}
        />
        <SelectorSelectedColumn
          kind={kind}
          label={label}
          ids={ids}
          max={max}
          disabled={disabled}
          selection={selection}
        />
      </div>
      {drag ? (
        <SortableDragPreview drag={drag} label={selection.labelFor(drag.id)} />
      ) : null}
      <span className="sr-only" aria-live="polite" role="status">
        {selection.announcement}
      </span>
    </div>
  );
}
