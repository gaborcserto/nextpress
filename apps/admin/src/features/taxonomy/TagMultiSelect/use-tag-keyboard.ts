import { nextActiveOption } from "./tag-option-navigation";

import type { KeyboardEvent } from "react";

import type { TagValue } from "./TagMultiSelect.types";
import type { TagCreation } from "./use-tag-creation";

/** What the keyboard needs from the combobox, gathered once per render. */
export type TagKeyboardContext = {
  disabled: boolean | undefined;
  open: boolean;
  query: string;
  trimmedQuery: string;
  loading: boolean;
  searchError: string | null;
  optionCount: number;
  activeId: string | undefined;
  activeIndex: number | null;
  listboxId: string;
  selectableOptions: TagValue[];
  selectedTags: TagValue[];
  showCreate: boolean;
  creation: TagCreation;
  addTag: (tag: TagValue) => void;
  removeTag: (tag: TagValue) => void;
  closeOptions: () => void;
  setOpen: (open: boolean) => void;
  setActiveIndex: (index: number | null) => void;
};

/** Arrow keys move the active option and open the list; the option is scrolled into view next frame. */
function moveActiveOption(
  event: KeyboardEvent<HTMLInputElement>,
  ctx: TagKeyboardContext,
  key: "ArrowDown" | "ArrowUp",
) {
  event.preventDefault();
  const next = nextActiveOption({
    key,
    activeId: ctx.activeId,
    activeIndex: ctx.activeIndex,
    optionCount: ctx.optionCount,
  });
  ctx.setOpen(true);
  ctx.setActiveIndex(next);
  requestAnimationFrame(() => {
    document
      .getElementById(`${ctx.listboxId}-${next}`)
      ?.scrollIntoView?.({ block: "nearest" });
  });
}

/** Enter adds the active option, or creates the typed tag when no option applies. */
function commitQuery(
  event: KeyboardEvent<HTMLInputElement>,
  ctx: TagKeyboardContext,
) {
  event.preventDefault();

  if (ctx.loading || ctx.searchError || ctx.creation.creatingRef.current) {
    return;
  }

  const index = ctx.activeId ? (ctx.activeIndex ?? 0) : 0;
  const option = ctx.selectableOptions[index];

  if (option) {
    ctx.addTag(option);

    return;
  }

  if (ctx.showCreate) {
    void ctx.creation.createTag();
  }
}

/** Keyboard behavior of the combobox: move through options, add or create, remove the last tag, close. */
export function useTagKeyboard(ctx: TagKeyboardContext) {
  return function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (
      event.nativeEvent.isComposing ||
      ctx.disabled ||
      ctx.creation.creatingRef.current
    ) {
      return;
    }

    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      ctx.optionCount > 0
    ) {
      moveActiveOption(event, ctx, event.key);

      return;
    }

    if (event.key === "Enter" && ctx.trimmedQuery) {
      commitQuery(event, ctx);

      return;
    }

    if (
      event.key === "Backspace" &&
      !ctx.query &&
      ctx.selectedTags.length > 0
    ) {
      ctx.removeTag(ctx.selectedTags[ctx.selectedTags.length - 1]);

      return;
    }

    if (event.key === "Escape" && ctx.open) {
      event.preventDefault();
      event.stopPropagation();
      ctx.closeOptions();
    }
  };
}
