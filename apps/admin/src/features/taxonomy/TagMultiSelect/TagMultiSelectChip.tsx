"use client";

import { FaTimes } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import type { TagMultiSelectChipProps } from "./TagMultiSelect.types";

/**
 * Selected tag "chip" rendered as a DaisyUI button.
 * The X button removes the tag.
 */
export function TagMultiSelectChip({
  tag,
  onRemoveAction,
}: TagMultiSelectChipProps) {
  const translate = useTranslations();

  return (
    <button
      type="button"
      className="btn btn-sm btn-soft btn-primary gap-2"
      onClick={() => onRemoveAction(tag)}
      aria-label={translate("taxonomy.removeNamed", { name: tag.name })}
      title={translate("general.actions.remove")}
    >
      <span className="truncate max-w-56">{tag.name}</span>
      <span aria-hidden="true" className="opacity-70">
        <FaTimes />
      </span>
    </button>
  );
}
