import { useState } from "react";
import { FaPlus, FaSearch } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Input, SegmentedControl } from "@/ui/primitives";

import styles from "./HomepageSelector.module.css";
import { pickerKeys } from "./selector-model";
import { SelectorResultList } from "./SelectorResultList";

import type { ContentTypeFilter } from "./selector-model";
import type { SelectorSelectedProps } from "./SelectorSelectedColumn";
import type { SelectorSearchState } from "./use-homepage-selector";

export type SelectorAvailableProps = SelectorSelectedProps & {
  search: SelectorSearchState;
};

/** The search column: query, content-type filter, results and the add action. */
export function SelectorAvailableColumn({
  search,
  ...column
}: SelectorAvailableProps) {
  const translate = useTranslations();
  const [typeFilter, setTypeFilter] = useState<ContentTypeFilter>("ALL");
  const keys = pickerKeys[column.kind];
  const { selection, disabled } = column;

  return (
    <div className={styles.available}>
      <h4 className="text-sm font-semibold">{translate(keys.add)}</h4>
      <Input
        aria-label={translate(keys.search)}
        type="search"
        size="sm"
        fullWidth
        disabled={disabled}
        value={search.query}
        placeholder={translate(keys.search)}
        leftIcon={<FaSearch size={14} aria-hidden="true" />}
        onChange={(event) => search.setQuery(event.target.value)}
      />
      {column.kind === "content" ? (
        <SelectorTypeFilter
          value={typeFilter}
          disabled={disabled}
          onChange={setTypeFilter}
        />
      ) : null}
      <SelectorResultList {...column} typeFilter={typeFilter} search={search} />
      {selection.notice ? (
        <p className="text-sm text-(--text-muted)" role="status">
          {selection.notice}
        </p>
      ) : null}
      <SelectorAddButton
        disabled={disabled || selection.picked.length === 0}
        count={selection.picked.length}
        onAdd={selection.addPicked}
      />
    </div>
  );
}

function SelectorAddButton({
  disabled,
  count,
  onAdd,
}: {
  disabled: boolean;
  count: number;
  onAdd: () => void;
}) {
  const translate = useTranslations();

  return (
    <AdminButton
      type="button"
      variant="solid"
      color="primary"
      size="md"
      fullWidth
      icon={FaPlus}
      disabled={disabled}
      onClick={onAdd}
    >
      {translate("homepage.picker.addSelected", { count })}
    </AdminButton>
  );
}

function SelectorTypeFilter({
  value,
  disabled,
  onChange,
}: {
  value: ContentTypeFilter;
  disabled: boolean;
  onChange: (filter: ContentTypeFilter) => void;
}) {
  const translate = useTranslations();

  return (
    <SegmentedControl<ContentTypeFilter>
      label={translate("homepage.picker.filterLabel")}
      value={value}
      options={[
        { value: "ALL", label: translate("homepage.picker.filterAll") },
        { value: "POST", label: translate("homepage.picker.filterPosts") },
        { value: "PAGE", label: translate("homepage.picker.filterPages") },
      ]}
      disabled={disabled}
      onChangeAction={onChange}
    />
  );
}
