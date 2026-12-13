"use client";

import { useTranslations } from "@/lib/i18n/use-translations";

import type { TagMultiSelectDropdownProps } from "./TagMultiSelect.types";

/**
 * Highlight the matching part of the option label by underlining it.
 * Case-insensitive.
 */
function underlineMatch(label: string, query?: string) {
  const q = (query ?? "").trim();

  if (!q) {
    return label;
  }

  const lowerLabel = label.toLowerCase();
  const lowerQ = q.toLowerCase();

  const start = lowerLabel.indexOf(lowerQ);

  if (start === -1) {
    return label;
  }

  const end = start + q.length;

  return (
    <>
      {label.slice(0, start)}
      <u>{label.slice(start, end)}</u>
      {label.slice(end)}
    </>
  );
}

export function TagMultiSelectDropdown({
  open,
  activeId,
  options,
  showCreate,
  createLabel,
  listboxId,
  query,
  onSelectOptionAction,
  onCreateOptionAction,
}: TagMultiSelectDropdownProps) {
  const translate = useTranslations();

  if (!open) {
    return null;
  }

  return (
    <ul
      id={listboxId}
      role="listbox"
      aria-label={translate("taxonomy.availableTags")}
      className="absolute left-0 top-full z-50 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-(--surface-border) bg-(--surface-bg) shadow"
    >
      {options.map((option, index) => {
        const id = `${listboxId}-${index}`;

        return (
          <li
            key={option.id}
            id={id}
            role="option"
            aria-selected={activeId === id}
            className="cursor-pointer px-3 py-2 text-sm hover:bg-(--surface-subtle) aria-selected:bg-(--accent-soft)"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelectOptionAction(option)}
          >
            {underlineMatch(option.name, query)}
          </li>
        );
      })}
      {showCreate && (
        <li
          id={`${listboxId}-${options.length}`}
          role="option"
          aria-selected={activeId === `${listboxId}-${options.length}`}
          className="cursor-pointer px-3 py-2 text-sm text-(--accent-text) hover:bg-(--surface-subtle) aria-selected:bg-(--accent-soft)"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void onCreateOptionAction()}
        >
          {createLabel}
        </li>
      )}
    </ul>
  );
}
