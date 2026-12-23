import { useTranslations } from "@/lib/i18n/use-translations";
import { cx } from "@/ui/utils/class-names";

import { TagMultiSelectDropdown } from "./TagMultiSelectDropdown";
import { TagMultiSelectInput } from "./TagMultiSelectInput";

import type { RefObject } from "react";

import type { useTagMultiSelect } from "./use-tag-multi-select";

type Combobox = ReturnType<typeof useTagMultiSelect>;

type TagMultiSelectControlProps = {
  combobox: Combobox;
  inputRef: RefObject<HTMLInputElement | null>;
  inputId: string;
  label: string | undefined;
  placeholder: string;
  disabled: boolean | undefined;
};

/** The text field with its dropdown of options and creation. */
export function TagMultiSelectControl({
  combobox,
  inputRef,
  inputId,
  label,
  placeholder,
  disabled,
}: TagMultiSelectControlProps) {
  const translate = useTranslations();
  const creating = combobox.creation.creating;

  return (
    <div className="relative min-w-0">
      <div
        className={cx(
          "input admin-multivalue-control w-full flex items-center gap-2",
          "min-h-(--control-min-height) min-w-0 px-2 py-1",
        )}
        onClick={() => {
          inputRef.current?.focus();
          combobox.setOpen(true);
        }}
      >
        <TagMultiSelectInput
          ref={inputRef}
          id={inputId}
          value={combobox.query}
          aria-label={label ? undefined : translate("taxonomy.selectTag")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={combobox.expanded}
          aria-controls={combobox.expanded ? combobox.listboxId : undefined}
          aria-activedescendant={combobox.activeId}
          aria-describedby={`${inputId}-help`}
          aria-busy={combobox.loading || creating || undefined}
          disabled={disabled}
          readOnly={creating}
          onFocus={() => combobox.setOpen(true)}
          onChange={(nextValue) => {
            combobox.setQuery(nextValue);
            combobox.setActiveIndex(null);
            combobox.setOpen(true);
          }}
          onKeyDown={combobox.handleKeyDown}
          placeholder={placeholder}
          className={cx(
            // Make the input comfortable: not full-width, but still responsive.
            "bg-transparent outline-none",
            "w-full min-w-0 max-w-md",
          )}
        />
      </div>

      <TagMultiSelectOptions combobox={combobox} />
    </div>
  );
}

/** The options under the field, with the create action for a query that names no existing tag. */
function TagMultiSelectOptions({ combobox }: { combobox: Combobox }) {
  const translate = useTranslations();
  const { trimmedQuery } = combobox;

  return (
    <TagMultiSelectDropdown
      open={combobox.expanded}
      activeId={combobox.activeId}
      options={combobox.selectableOptions}
      listboxId={combobox.listboxId}
      query={trimmedQuery}
      showCreate={combobox.showCreate}
      createLabel={
        trimmedQuery
          ? translate("taxonomy.createNamed", { name: trimmedQuery })
          : undefined
      }
      onSelectOptionAction={combobox.addTag}
      onCreateOptionAction={combobox.creation.createTag}
    />
  );
}
