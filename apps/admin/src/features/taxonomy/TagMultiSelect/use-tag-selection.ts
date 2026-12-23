import type { RefObject } from "react";

import type { TagValue } from "../tag.types";

/** Adds and removes tags. Adding clears the search through `onAddedAction`; removing returns focus to the input. */
export function useTagSelection({
  selectedTags,
  onChangeAction,
  inputRef,
  onAddedAction,
}: {
  selectedTags: TagValue[];
  onChangeAction: (value: TagValue[]) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onAddedAction: () => void;
}) {
  function addTag(tag: TagValue) {
    if (selectedTags.some((current) => current.id === tag.id)) {
      return;
    }

    onChangeAction([...selectedTags, tag]);
    onAddedAction();
  }

  function removeTag(tag: TagValue) {
    inputRef.current?.focus();
    onChangeAction(selectedTags.filter((current) => current.id !== tag.id));
  }

  return { addTag, removeTag };
}
