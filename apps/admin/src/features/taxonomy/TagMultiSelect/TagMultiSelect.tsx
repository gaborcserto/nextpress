"use client";

import { pluralCategory } from "@nextpress/shared/i18n";
import { useRef, useState, useId, useMemo, type KeyboardEvent } from "react";

import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { useTranslations } from "@/lib/i18n/use-translations";

import { TagMultiSelectChip } from "./TagMultiSelectChip";
import { TagMultiSelectDropdown } from "./TagMultiSelectDropdown";
import { TagMultiSelectInput } from "./TagMultiSelectInput";
import { useTagMultiSelectSearch } from "./TagMultiSelectSearch.hook";

import type { TagMultiSelectProps, TagValue } from "./TagMultiSelect.types";

/** Small utility to compose classNames conditionally. */
const cx = (...classes: Array<string | false | undefined>) =>
  classes.filter(Boolean).join(" ");

export function TagMultiSelect({
  className,
  label,
  value,
  onChangeAction,
  loadOptionsAction,
  createTagAction,
  placeholder: providedPlaceholder,
}: TagMultiSelectProps) {
  const translate = useTranslations();
  const placeholder = providedPlaceholder ?? translate("taxonomy.addTag");
  const locale = useAdminLocale();

  /**
   * Ensure selectedTags has a stable reference
   * to satisfy exhaustive-deps and avoid unnecessary recalculations.
   */
  const selectedTags = useMemo<TagValue[]>(() => {
    return Array.isArray(value) ? value : [];
  }, [value]);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<"taxonomy.tagCreateError" | null>(null);
  const creatingRef = useRef(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const listboxId = useId();

  const {
    options,
    loading,
    error: searchError,
  } = useTagMultiSelectSearch(query, loadOptionsAction, 2);

  const trimmedQuery = query.trim();

  /**
   * Hide already-selected tags from the dropdown,
   * so clicking an item always produces a visible action.
   */
  const selectableOptions = useMemo(() => {
    const selectedIds = new Set(selectedTags.map((t) => t.id));

    return options.filter((opt) => !selectedIds.has(opt.id));
  }, [options, selectedTags]);

  /** Add tag (avoid duplicates) */
  const addTag = (tag: TagValue): void => {
    const alreadySelected = selectedTags.some(
      (current) => current.id === tag.id,
    );

    if (alreadySelected) {
      return;
    }

    onChangeAction([...selectedTags, tag]);
    resetSearch();
  };

  /** Remove tag */
  const removeTag = (tag: TagValue): void => {
    onChangeAction(selectedTags.filter((current) => current.id !== tag.id));
  };

  /** Reset search input + dropdown */
  const resetSearch = (): void => {
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  };

  /**
   * Keyboard UX:
   * - Enter with non-empty query:
   *    - If there are search results → pick the first selectable one.
   *    - Otherwise → create a new tag via `createTagAction`.
   * - Backspace with empty query:
   *    - Remove the last selected tag.
   * - Escape: close dropdown.
   */
  const handleKeyDown = async (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && trimmedQuery) {
      event.preventDefault();

      if (loading || searchError || creatingRef.current) {
        return;
      }

      if (selectableOptions.length > 0) {
        addTag(selectableOptions[0]);

        return;
      }

      await handleCreateClick();

      return;
    }

    if (event.key === "Backspace" && !query && selectedTags.length > 0) {
      removeTag(selectedTags[selectedTags.length - 1]);

      return;
    }

    if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const showCreate =
    !!createTagAction &&
    trimmedQuery.length > 0 &&
    !selectableOptions.some(
      (option) => option.name.toLowerCase() === trimmedQuery.toLowerCase(),
    );

  const handleCreateClick = async (): Promise<void> => {
    if (
      !createTagAction ||
      !trimmedQuery ||
      loading ||
      searchError ||
      creatingRef.current
    ) {
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    setError(null);

    try {
      const newTag = await createTagAction(trimmedQuery);
      addTag(newTag);
    } catch {
      setError("taxonomy.tagCreateError");
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  return (
    <div
      className={cx("form-control w-full min-w-0", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      {label && (
        <label className="label" htmlFor={inputId}>
          <span className="label-text">{label}</span>
        </label>
      )}

      <div className="relative min-w-0">
        <div
          className={cx(
            "input input-bordered admin-multivalue-control w-full flex items-center gap-2",
            "min-h-(--control-min-height) min-w-0 px-2 py-1",
          )}
          onClick={() => {
            inputRef.current?.focus();
            setOpen(true);
          }}
        >
          <TagMultiSelectInput
            ref={inputRef}
            id={inputId}
            value={query}
            aria-label={label ? undefined : translate("taxonomy.selectTag")}
            disabled={creating}
            onFocus={() => setOpen(true)}
            onChange={(nextValue) => {
              setQuery(nextValue);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={cx(
              // Make the input comfortable: not full-width, but still responsive.
              "bg-transparent outline-none",
              "w-full min-w-0 max-w-md",
            )}
          />
        </div>

        <TagMultiSelectDropdown
          open={open}
          loading={loading || creating}
          options={selectableOptions}
          listboxId={listboxId}
          query={trimmedQuery}
          showCreate={showCreate && !loading && !creating && !searchError}
          createLabel={
            trimmedQuery
              ? translate("taxonomy.createNamed", { name: trimmedQuery })
              : undefined
          }
          onSelectOptionAction={addTag}
          onCreateOptionAction={handleCreateClick}
        />
      </div>

      {(error || searchError) && (
        <p role="alert" className="text-sm text-error">
          {error
            ? translate(error)
            : searchError
              ? translate(searchError)
              : null}
        </p>
      )}

      {selectedTags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {selectedTags.map((tag) => (
            <TagMultiSelectChip
              key={`${tag.id ?? "new"}-${tag.slug}`}
              tag={tag}
              onRemoveAction={removeTag}
            />
          ))}
        </div>
      )}

      {/* Screen reader summary */}
      <div className="sr-only" aria-live="polite">
        {translate(
          pluralCategory(locale, selectedTags.length) === "one"
            ? "taxonomy.selectedOne"
            : "taxonomy.selectedOther",
          { count: selectedTags.length },
        )}
      </div>
    </div>
  );
}
