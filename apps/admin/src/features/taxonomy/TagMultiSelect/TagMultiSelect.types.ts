import type { KeyboardEvent, InputHTMLAttributes } from "react";

import type { TagCreateFn, TagLoadOptionsFn, TagValue } from "../tag.types";

export type { TagLoadOptionsFn, TagValue } from "../tag.types";

/** Accessible name of a selected item's remove button; categories and tags use different wording. */
export type TagRemoveLabelKey =
  | "taxonomy.removeNamed"
  | "taxonomy.removeCategoryNamed";

export type TagMultiSelectProps = {
  className?: string;
  label?: string;
  /** Selected tags */
  value?: TagValue[];
  /** Called whenever selection changes */
  onChangeAction: (value: TagValue[]) => void;
  loadOptionsAction: TagLoadOptionsFn;
  createTagAction?: TagCreateFn;
  placeholder?: string;
  disabled?: boolean;
  removeLabelKey?: TagRemoveLabelKey;
};

export type TagMultiSelectChipProps = {
  tag: TagValue;
  disabled?: boolean;
  onRemoveAction: (tag: TagValue) => void;
  removeLabelKey: TagRemoveLabelKey;
};

/**
 * Input props:
 * - extend standard HTML input attributes (id, aria-*, etc)
 * - but use string value + custom onChange/onKeyDown
 */
export type TagMultiSelectInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "onKeyDown"
> & {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
};

export type TagMultiSelectDropdownProps = {
  open: boolean;
  activeId?: string;
  options: TagValue[];
  showCreate: boolean;
  createLabel?: string;

  listboxId: string;

  /** Current query for highlighting matches */
  query?: string;

  onSelectOptionAction: (tag: TagValue) => void;
  onCreateOptionAction: () => Promise<void> | void;
};
