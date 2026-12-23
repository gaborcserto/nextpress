import { Fragment, useId, useRef, type ReactNode, type RefObject } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Select } from "@/ui/primitives";

import { ToolbarSearch, type ToolbarSearchWidth } from "./ToolbarSearch";

import type { ContentListQuery } from "@/hooks/useContentList";

type FilterField = {
  name: string;
  label: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
};

type ListFiltersProps = {
  query: ContentListQuery;
  fields: FilterField[];
  children?: ReactNode;
  trailingControls?: ReactNode;
  searchWidth?: ToolbarSearchWidth;
};

export default function ListFilters({
  query,
  fields,
  children,
  trailingControls,
  searchWidth,
}: ListFiltersProps) {
  const prefix = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const filterKey = JSON.stringify(
    fields.map(({ name }) => query.values.get(name)),
  );

  return (
    <form
      ref={formRef}
      className="admin-filter-toolbar admin-list-toolbar"
      onSubmit={(event) => {
        event.preventDefault();
        query.onApplyAction(new FormData(event.currentTarget));
      }}
    >
      {children}
      <Fragment key={filterKey}>
        {fields.map((field) => (
          <ListFilterControl
            key={field.name}
            field={field}
            id={prefix + field.name}
            query={query}
            formRef={formRef}
            searchWidth={searchWidth}
          />
        ))}
      </Fragment>
      {trailingControls}
    </form>
  );
}

/** A select applies its choice at once; a search field waits for its submit button. */
function ListFilterControl({
  field: { name, label, options, placeholder },
  id,
  query,
  formRef,
  searchWidth,
}: {
  field: FilterField;
  id: string;
  query: ContentListQuery;
  formRef: RefObject<HTMLFormElement | null>;
  searchWidth?: ToolbarSearchWidth;
}) {
  const translate = useTranslations("general");
  const value = query.values.get(name) ?? "";

  if (!options) {
    return (
      <ToolbarSearch
        id={id}
        name={name}
        aria-label={label}
        placeholder={placeholder}
        type="search"
        width={searchWidth}
        maxLength={200}
        defaultValue={value}
        submitLabel={translate("searchSubmit", {
          label: label.toLowerCase(),
        })}
      />
    );
  }

  return (
    <Select
      id={id}
      name={name}
      aria-label={label}
      defaultValue={
        options.some((option) => option.value === value)
          ? value
          : options[0]?.value
      }
      options={options}
      onChangeAction={(selected) => {
        const form = formRef.current;

        if (form) {
          const filters = new FormData(form);
          filters.set(name, selected);
          query.onApplyAction(filters);
        }
      }}
    />
  );
}
