import { Fragment } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { SortableDropPlaceholder } from "@/ui/components/Sortable";

import styles from "./HomepageSelector.module.css";
import { SelectorSelectedRow } from "./SelectorSelectedRow";

import type { SelectorKind } from "./selector-model";
import type { HomepageSelection } from "./use-homepage-selector";

export type SelectorSelectedProps = {
  kind: SelectorKind;
  label: string;
  ids: readonly string[];
  max: number;
  disabled: boolean;
  selection: HomepageSelection;
};

/** The ordered selection column: count, reorder hint, empty state and the sortable list. */
export function SelectorSelectedColumn({
  kind,
  label,
  ids,
  max,
  disabled,
  selection,
}: SelectorSelectedProps) {
  const translate = useTranslations();

  return (
    <div className={styles.structure}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold">{label}</h4>
        <p className="text-sm text-(--text-muted)">
          {translate("homepage.selection.count", { count: ids.length, max })}
        </p>
      </div>
      {ids.length > 1 ? (
        <p className="text-xs text-(--text-muted)">
          {translate("homepage.selection.reorderHint")}
        </p>
      ) : null}
      {ids.length === 0 ? (
        <p className={styles.emptySelection}>
          {translate(
            kind === "category"
              ? "homepage.selection.emptyCategories"
              : "homepage.selection.emptyStories",
          )}
        </p>
      ) : (
        <SelectorOrderedList
          label={label}
          ids={ids}
          disabled={disabled}
          selection={selection}
        />
      )}
    </div>
  );
}

function SelectorOrderedList({
  label,
  ids,
  disabled,
  selection,
}: {
  label: string;
  ids: readonly string[];
  disabled: boolean;
  selection: HomepageSelection;
}) {
  const { drag, placeholderIndex } = selection.sortable;

  return (
    <ol aria-label={label} className="grid min-w-0 gap-3" data-sortable-list>
      {ids.map((id, index) => (
        <Fragment key={id}>
          {placeholderIndex === index && drag ? (
            <SortableDropPlaceholder height={drag.height} />
          ) : null}
          <SelectorSelectedRow
            id={id}
            index={index}
            count={ids.length}
            disabled={disabled}
            selection={selection}
          />
        </Fragment>
      ))}
      {placeholderIndex === ids.length && drag ? (
        <SortableDropPlaceholder height={drag.height} />
      ) : null}
    </ol>
  );
}
