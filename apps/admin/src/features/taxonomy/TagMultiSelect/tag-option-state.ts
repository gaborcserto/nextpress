import type { TagCreateFn, TagValue } from "../tag.types";

/**
 * Derives what the dropdown shows from the search and selection state. The create option appears only
 * for a query that names no existing tag, and never while a search or creation is pending.
 */
export function deriveOptionState({
  remote,
  search,
  selectedTags,
  trimmedQuery,
  creating,
  createTagAction,
  disabled,
}: {
  remote: { options: TagValue[]; loading: boolean; error: string | null };
  search: { open: boolean; activeIndex: number | null; listboxId: string };
  selectedTags: TagValue[];
  trimmedQuery: string;
  creating: boolean;
  createTagAction: TagCreateFn | undefined;
  disabled: boolean | undefined;
}) {
  const { options, loading, error: searchError } = remote;
  const { open, activeIndex, listboxId } = search;
  const selectedIds = new Set(selectedTags.map((tag) => tag.id));
  // Already-selected tags are hidden, so choosing an option always produces a visible change.
  const selectableOptions = options.filter((opt) => !selectedIds.has(opt.id));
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

  return { selectableOptions, showCreate, optionCount, expanded, activeId };
}
