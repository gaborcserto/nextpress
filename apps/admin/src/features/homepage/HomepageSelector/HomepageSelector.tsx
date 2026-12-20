"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { FaPlus, FaSearch } from "react-icons/fa";

import { MediaThumbnail } from "@/features/media/MediaThumbnail";
import { useTranslations } from "@/lib/i18n/use-translations";
import { SelectionOption } from "@/ui/components/SelectionOption";
import {
  SortableDragPreview,
  SortableDropPlaceholder,
  SortableRemoveButton,
  SortableRow,
  sortableHandleId,
  useSortableReorder,
} from "@/ui/components/Sortable";
import sortableStyles from "@/ui/components/Sortable/Sortable.module.css";
import { AdminButton, Input, SegmentedControl } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";

import {
  addSelection,
  moveSelection,
  removeSelection,
} from "../homepage-selection";
import styles from "./HomepageSelector.module.css";

import type { AdminHomepageSettings } from "@nextpress/shared/homepage-settings";

const contentTypeKey = {
  POST: "homepage.contentType.post",
  STANDARD: "homepage.contentType.standard",
  GALLERY: "homepage.contentType.gallery",
} as const;

export type SelectorCover = NonNullable<
  AdminHomepageSettings["references"]["posts"][number]["cover"]
>;

export type SelectorOption = {
  id: string;
  label: string;
  /** Carousel candidates carry their content type, so a post and a page can be told apart. */
  contentType?: "POST" | "STANDARD" | "GALLERY";
  detail?: string;
  cover?: SelectorCover | null;
  /** False for a selected story that is no longer publicly visible. */
  available?: boolean;
};

type HomepageSelectorProps = {
  /** Visible group name, also used to name the list for assistive technology. */
  label: string;
  kind: "story" | "category" | "content";
  ids: readonly string[];
  /** Labels for the selected ids; a missing id is shown as unavailable only once it is known to be gone. */
  selected: readonly SelectorOption[];
  max: number;
  search: (query: string, signal: AbortSignal) => Promise<SelectorOption[]>;
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

/** A drop lands at `index` in the list once the row at `from` is taken out. */
type ReorderTarget = { from: number; index: number };

type ContentTypeFilter = "ALL" | "POST" | "PAGE";

/**
 * Searchable, multi-select picker with an ordered selection, laid out like the Menus editor: the
 * available items on the left and the chosen order on the right. The left column stacks above the
 * right when the panel itself is too narrow, so the layout follows the editor width, not the viewport.
 * Reordering works by pointer drag on the handle and by keyboard through the move buttons.
 * Removing an item only changes the homepage; the story or category itself is untouched.
 */
/** Same status treatment as Menus rows: a published story is green, an unavailable one is warning-coloured. */
function rowStatus(option: SelectorOption | undefined) {
  if (!option) {
    return undefined;
  }

  return option.available === false ? "draft" : "published";
}

export function HomepageSelector({
  label,
  kind,
  ids,
  selected,
  max,
  search,
  onChange,
  disabled = false,
}: HomepageSelectorProps) {
  const translate = useTranslations();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SelectorOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [picked, setPicked] = useState<SelectorOption[]>([]);
  const [typeFilter, setTypeFilter] = useState<ContentTypeFilter>("ALL");
  const [announcement, setAnnouncement] = useState("");
  const focusAfterRender = useRef<string | null>(null);
  const [notice, setNotice] = useState("");

  const selectedById = new Map(selected.map((option) => [option.id, option]));

  const labelFor = (id: string) =>
    selectedById.get(id)?.label ??
    translate("homepage.selection.unavailableStory");

  const remaining = max - ids.length;
  const searchLabel = translate(
    kind === "content"
      ? "homepage.picker.searchContent"
      : kind === "story"
        ? "homepage.picker.searchStories"
        : "homepage.picker.searchCategories",
  );
  const visibleResults = results.filter(
    (option) =>
      kind !== "content" ||
      typeFilter === "ALL" ||
      (typeFilter === "POST"
        ? option.contentType === "POST"
        : option.contentType !== "POST"),
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      setSearchError(false);
      search(query.trim(), controller.signal)
        .then((options) => {
          if (!controller.signal.aborted) {
            setResults(options);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // The search function is stable per screen; only the query drives refetching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function togglePick(option: SelectorOption, checked: boolean) {
    setNotice("");
    setPicked((current) =>
      checked
        ? [...current.filter(({ id }) => id !== option.id), option]
        : current.filter(({ id }) => id !== option.id),
    );
  }

  function addPicked() {
    let next = [...ids];
    const added: SelectorOption[] = [];
    let skipped = 0;

    for (const option of picked) {
      const result = addSelection(next, option.id, max);

      if (result.ok) {
        next = result.ids;
        added.push(option);
      } else {
        skipped += 1;
      }
    }

    if (added.length > 0) {
      onChange(next);
      setAnnouncement(
        translate("homepage.selection.addedCount", { count: added.length }),
      );
    }

    setPicked([]);
    setNotice(
      skipped > 0
        ? translate("homepage.picker.limitReached", { count: max })
        : "",
    );
  }

  function remove(id: string) {
    const title = labelFor(id);
    const index = ids.indexOf(id);

    focusAfterRender.current = ids[index + 1] ?? ids[index - 1] ?? null;
    onChange(removeSelection(ids, id));
    setAnnouncement(translate("homepage.selection.removed", { label: title }));
  }

  function move(from: number, to: number) {
    const next = moveSelection(ids, from, to);

    if (next.join("\n") === ids.join("\n")) {
      return;
    }

    focusAfterRender.current = ids[from] ?? null;
    onChange(next);
    setAnnouncement(
      translate("homepage.selection.moved", {
        label: labelFor(ids[from] ?? ""),
        position: to + 1,
        count: ids.length,
      }),
    );
  }

  useEffect(() => {
    const id = focusAfterRender.current;

    if (id) {
      focusAfterRender.current = null;
      document.getElementById(sortableHandleId(id))?.focus();
    }
  }, [ids]);

  const sortable = useSortableReorder<ReorderTarget>({
    disabled,
    order: ids,
    onKeyboardMove: (id, direction) => {
      const index = ids.indexOf(id);

      if (index + direction >= 0 && index + direction < ids.length) {
        move(index, index + direction);
      }
    },
    restingTarget: (id) => {
      const from = ids.indexOf(id);

      return from < 0 ? null : { from, index: from };
    },
    projectTarget: ({ id, slotIndex }) => ({
      from: ids.indexOf(id),
      index: Math.min(slotIndex, ids.length - 1),
    }),
    isSameTarget: (current, next) =>
      current.from === next.from && current.index === next.index,
    placeholderIndex: ({ from, index }) => (index < from ? index : index + 1),
    commit: (_id, target) => move(target.from, target.index),
  });

  const pickedIds = new Set(picked.map(({ id }) => id));
  const addLabel = translate(
    kind === "content"
      ? "homepage.picker.addContent"
      : kind === "story"
        ? "homepage.picker.addStories"
        : "homepage.picker.addCategories",
  );
  const emptyResultsLabel = translate(
    kind === "content"
      ? "homepage.picker.noContent"
      : kind === "story"
        ? "homepage.picker.noStories"
        : "homepage.picker.noCategories",
  );

  return (
    <div className={styles.picker}>
      <div className={styles.columns}>
        <div className={styles.available}>
          <h4 className="text-sm font-semibold">{addLabel}</h4>
          <Input
            aria-label={searchLabel}
            type="search"
            size="sm"
            fullWidth
            disabled={disabled}
            value={query}
            placeholder={searchLabel}
            leftIcon={<FaSearch size={14} aria-hidden="true" />}
            onChange={(event) => setQuery(event.target.value)}
          />
          {kind === "content" ? (
            <SegmentedControl<ContentTypeFilter>
              label={translate("homepage.picker.filterLabel")}
              value={typeFilter}
              options={[
                { value: "ALL", label: translate("homepage.picker.filterAll") },
                {
                  value: "POST",
                  label: translate("homepage.picker.filterPosts"),
                },
                {
                  value: "PAGE",
                  label: translate("homepage.picker.filterPages"),
                },
              ]}
              disabled={disabled}
              onChangeAction={setTypeFilter}
            />
          ) : null}
          <div className={styles.optionList} aria-busy={searching}>
            {searchError ? (
              <p role="alert" className="text-sm">
                {translate("homepage.picker.searchError")}
              </p>
            ) : null}
            {!searchError && searching && results.length === 0 ? (
              <p className="text-sm text-(--text-muted)" role="status">
                {translate("homepage.picker.searching")}
              </p>
            ) : null}
            {!searchError && !searching && results.length === 0 ? (
              <p className="text-sm text-(--text-muted)">{emptyResultsLabel}</p>
            ) : null}
            <ul
              aria-label={translate("homepage.picker.results", {
                group: label,
              })}
              className="grid gap-1"
            >
              {visibleResults.map((option) => {
                const isSelected = ids.includes(option.id);
                const isPicked = pickedIds.has(option.id);
                const blocked = !isPicked && remaining - picked.length <= 0;

                return (
                  <li key={option.id}>
                    <SelectionOption
                      id={`homepage-option-${kind}-${option.id}`}
                      title={option.label}
                      checked={isSelected || isPicked}
                      disabled={disabled || isSelected || blocked}
                      leading={
                        option.cover ? (
                          <span className="w-12 shrink-0">
                            <MediaThumbnail asset={option.cover} />
                          </span>
                        ) : null
                      }
                      meta={
                        option.contentType || option.detail ? (
                          <span className="grid gap-0.5">
                            {option.contentType ? (
                              <span className="admin-badge admin-badge-info w-fit">
                                {translate(contentTypeKey[option.contentType])}
                              </span>
                            ) : null}
                            {option.detail ? (
                              <span className="truncate text-xs text-(--text-muted)">
                                {option.detail}
                              </span>
                            ) : null}
                          </span>
                        ) : undefined
                      }
                      trailing={
                        isSelected ? (
                          <Badge>
                            {translate("homepage.picker.selectedBadge")}
                          </Badge>
                        ) : null
                      }
                      onCheckedChange={(checked) => togglePick(option, checked)}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
          {notice ? (
            <p className="text-sm text-(--text-muted)" role="status">
              {notice}
            </p>
          ) : null}
          <AdminButton
            type="button"
            variant="solid"
            color="primary"
            size="md"
            fullWidth
            icon={FaPlus}
            disabled={disabled || picked.length === 0}
            onClick={addPicked}
          >
            {translate("homepage.picker.addSelected", { count: picked.length })}
          </AdminButton>
        </div>

        <div className={styles.structure}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold">{label}</h4>
            <p className="text-sm text-(--text-muted)">
              {translate("homepage.selection.count", {
                count: ids.length,
                max,
              })}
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
            <ol
              aria-label={label}
              className="grid min-w-0 gap-3"
              data-sortable-list
            >
              {ids.map((id, index) => {
                const option = selectedById.get(id);
                const title = labelFor(id);
                const dragging = sortable.drag?.id === id;

                return (
                  <Fragment key={id}>
                    {sortable.placeholderIndex === index && sortable.drag ? (
                      <SortableDropPlaceholder height={sortable.drag.height} />
                    ) : null}
                    <SortableRow
                      id={id}
                      status={rowStatus(option)}
                      dragging={dragging}
                      className={styles.row}
                      headerClassName={styles.header}
                      handleProps={sortable.getHandleProps(id)}
                      handleLabel={translate("homepage.selection.dragNamed", {
                        label: title,
                      })}
                      handleTitle={translate("homepage.selection.dragHint")}
                      handleDisabled={disabled || ids.length < 2}
                      remove={
                        <SortableRemoveButton
                          label={translate("homepage.selection.removeNamed", {
                            label: title,
                          })}
                          onRemove={() => remove(id)}
                        />
                      }
                    >
                      {option?.cover ? (
                        <span className="w-12 shrink-0">
                          <MediaThumbnail asset={option.cover} />
                        </span>
                      ) : null}
                      <span className={styles.rowBody}>
                        <span
                          className={`${sortableStyles.title} ${styles.rowTitle}`}
                        >
                          <span className="text-(--text-muted)">
                            {translate("homepage.selection.position", {
                              position: index + 1,
                            })}
                            {" · "}
                          </span>
                          {title}
                        </span>
                        {option?.available === false ? (
                          <Badge>
                            {translate("homepage.selection.unavailable")}
                          </Badge>
                        ) : option?.detail ? (
                          <span className="truncate text-xs text-(--text-muted)">
                            {option.detail}
                          </span>
                        ) : null}
                      </span>
                      {option?.available !== false && option?.contentType ? (
                        <span className={styles.rowKind}>
                          {translate(contentTypeKey[option.contentType])}
                        </span>
                      ) : null}
                    </SortableRow>
                  </Fragment>
                );
              })}
              {sortable.placeholderIndex === ids.length && sortable.drag ? (
                <SortableDropPlaceholder height={sortable.drag.height} />
              ) : null}
            </ol>
          )}
        </div>
      </div>
      {sortable.drag ? (
        <SortableDragPreview
          drag={sortable.drag}
          label={labelFor(sortable.drag.id)}
        />
      ) : null}
      <span className="sr-only" aria-live="polite" role="status">
        {announcement}
      </span>
    </div>
  );
}
