import { useId, useRef } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { cx } from "@/ui/utils/class-names";

import { TagMultiSelectControl } from "./TagMultiSelectControl";
import { TagMultiSelectStatus } from "./TagMultiSelectStatus";
import { TagMultiSelectTags } from "./TagMultiSelectTags";
import { useTagMultiSelect } from "./use-tag-multi-select";

import type { TagMultiSelectProps } from "./TagMultiSelect.types";

/** A combobox that selects existing tags and can create new ones from the typed query. */
export function TagMultiSelect({
  className,
  label,
  value,
  onChangeAction,
  loadOptionsAction,
  createTagAction,
  disabled,
  placeholder: providedPlaceholder,
  removeLabelKey = "taxonomy.removeNamed",
}: TagMultiSelectProps) {
  const translate = useTranslations();
  const placeholder = providedPlaceholder ?? translate("taxonomy.addTag");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const combobox = useTagMultiSelect({
    value,
    onChangeAction,
    loadOptionsAction,
    createTagAction,
    disabled,
    inputRef,
  });

  return (
    <div
      className={cx("form-control w-full min-w-0", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          combobox.closeOptions();
        }
      }}
    >
      {label && (
        <label className="label" htmlFor={inputId}>
          <span className="label-text">{label}</span>
        </label>
      )}

      <TagMultiSelectControl
        combobox={combobox}
        inputRef={inputRef}
        inputId={inputId}
        label={label}
        placeholder={placeholder}
        disabled={disabled}
      />

      <p className="sr-only" id={`${inputId}-help`}>
        {translate("taxonomy.tagKeyboardHelp")}
      </p>
      <TagMultiSelectStatus combobox={combobox} disabled={disabled} />

      <TagMultiSelectTags
        tags={combobox.selectedTags}
        disabled={Boolean(disabled) || combobox.creation.creating}
        onRemoveAction={combobox.removeTag}
        removeLabelKey={removeLabelKey}
      />
    </div>
  );
}
