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
  disabled,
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
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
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

  const showCreate =
    !!createTagAction &&
    !!trimmedQuery &&
    !loading &&
    !creating &&
    !searchError &&
    ![...selectedTags, ...selectableOptions].some(
      (option) => option.name.toLowerCase() === trimmedQuery.toLowerCase(),
    );
  const optionCount =
    loading || creating ? 0 : selectableOptions.length + Number(showCreate);
  const expanded = open && !disabled && optionCount > 0;
  const activeId =
    expanded && activeIndex !== null && activeIndex < optionCount
      ? `${listboxId}-${activeIndex}`
      : undefined;

  function closeOptions() {
    setOpen(false);
    setActiveIndex(null);
  }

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
    inputRef.current?.focus();
    onChangeAction(selectedTags.filter((current) => current.id !== tag.id));
  };

  /** Reset search input + dropdown */
  const resetSearch = (): void => {
    setQuery("");
    closeOptions();
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || disabled || creatingRef.current) {
      return;
    }

    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      optionCount > 0
    ) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const index = activeId ? (activeIndex ?? 0) : step === 1 ? -1 : 0;
      const next = (index + step + optionCount) % optionCount;
      setOpen(true);
      setActiveIndex(next);
      requestAnimationFrame(() => {
        document
          .getElementById(`${listboxId}-${next}`)
          ?.scrollIntoView?.({ block: "nearest" });
      });

      return;
    }

    if (event.key === "Enter" && trimmedQuery) {
      event.preventDefault();

      if (loading || searchError || creatingRef.current) {
        return;
      }

      const index = activeId ? (activeIndex ?? 0) : 0;
      const option = selectableOptions[index];

      if (option) {
        addTag(option);

        return;
      }

      if (showCreate) {
        void handleCreateClick();
      }

      return;
    }

    if (event.key === "Backspace" && !query && selectedTags.length > 0) {
      removeTag(selectedTags[selectedTags.length - 1]);

      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      closeOptions();
    }
  };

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
          closeOptions();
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
            "input admin-multivalue-control w-full flex items-center gap-2",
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
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listboxId : undefined}
            aria-activedescendant={activeId}
            aria-describedby={`${inputId}-help`}
            aria-busy={loading || creating || undefined}
            disabled={disabled}
            readOnly={creating}
            onFocus={() => setOpen(true)}
            onChange={(nextValue) => {
              setQuery(nextValue);
              setActiveIndex(null);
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
          open={expanded}
          activeId={activeId}
          options={selectableOptions}
          listboxId={listboxId}
          query={trimmedQuery}
          showCreate={showCreate}
          createLabel={
            trimmedQuery
              ? translate("taxonomy.createNamed", { name: trimmedQuery })
              : undefined
          }
          onSelectOptionAction={addTag}
          onCreateOptionAction={handleCreateClick}
        />
      </div>

      <p className="sr-only" id={`${inputId}-help`}>
        {translate("taxonomy.tagKeyboardHelp")}
      </p>
      {open &&
        !disabled &&
        (loading ||
          creating ||
          (!!trimmedQuery && !optionCount && !searchError)) && (
          <p role="status" className="text-sm text-(--text-muted)">
            {translate(
              creating
                ? "general.saving"
                : loading
                  ? "taxonomy.searching"
                  : "taxonomy.noTagMatches",
            )}
          </p>
        )}

      {(error || searchError) && (
        <p role="alert" className="text-sm text-(--danger-text)">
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
              disabled={disabled || creating}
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
