import { deriveOptionState } from "./tag-option-state";
import { useTagMultiSelectSearch } from "./TagMultiSelectSearch.hook";
import { useTagCreation } from "./use-tag-creation";
import { useTagKeyboard } from "./use-tag-keyboard";
import { useTagSearchState } from "./use-tag-search-state";
import { useTagSelection } from "./use-tag-selection";

import type { RefObject } from "react";

import type { TagMultiSelectProps, TagValue } from "./TagMultiSelect.types";

/** Selection, option search and creation for the tag combobox; the view renders the returned state. */
export function useTagMultiSelect({
  value,
  onChangeAction,
  loadOptionsAction,
  createTagAction,
  disabled,
  inputRef,
}: Pick<
  TagMultiSelectProps,
  | "value"
  | "onChangeAction"
  | "loadOptionsAction"
  | "createTagAction"
  | "disabled"
> & { inputRef: RefObject<HTMLInputElement | null> }) {
  const selectedTags: TagValue[] = Array.isArray(value) ? value : [];
  const search = useTagSearchState(inputRef);
  const remote = useTagMultiSelectSearch(search.query, loadOptionsAction, 2);
  const trimmedQuery = search.query.trim();
  const { addTag, removeTag } = useTagSelection({
    selectedTags,
    onChangeAction,
    inputRef,
    onAddedAction: search.resetSearch,
  });
  const creation = useTagCreation({
    createTagAction,
    trimmedQuery,
    blocked: remote.loading || Boolean(remote.error),
    onCreatedAction: addTag,
  });
  const options = deriveOptionState({
    remote,
    search,
    selectedTags,
    trimmedQuery,
    creating: creation.creating,
    createTagAction,
    disabled,
  });
  const combobox = {
    ...search,
    disabled,
    loading: remote.loading,
    searchError: remote.error,
    trimmedQuery,
    selectedTags,
    ...options,
    creation,
    addTag,
    removeTag,
  };

  return {
    ...combobox,
    handleKeyDown: useTagKeyboard({ ...combobox, trimmedQuery }),
  };
}
