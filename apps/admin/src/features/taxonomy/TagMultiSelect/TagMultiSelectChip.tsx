"use client";

import { FaTimes } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import type { TagMultiSelectChipProps } from "./TagMultiSelect.types";

export function TagMultiSelectChip({
  tag,
  disabled,
  onRemoveAction,
}: TagMultiSelectChipProps) {
  const translate = useTranslations();

  return (
    <AdminButton
      type="button"
      size="sm"
      variant="soft"
      color="primary"
      disabled={disabled}
      onClick={() => onRemoveAction(tag)}
      aria-label={translate("taxonomy.removeNamed", { name: tag.name })}
      title={translate("general.actions.remove")}
    >
      <span className="truncate max-w-56">{tag.name}</span>
      <span aria-hidden="true" className="opacity-70">
        <FaTimes />
      </span>
    </AdminButton>
  );
}
