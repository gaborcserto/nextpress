import type { ReactNode } from "react";
import type { Descendant } from "slate";

export type SlateValue = Descendant[];

/** Toolbar controls an editor instance can show; the summary limits its set. */
export type SlateToolName =
  | "blockType"
  | "bold"
  | "italic"
  | "link"
  | "inlineCode"
  | "bulletedList"
  | "quote"
  | "image"
  | "underline"
  | "strikethrough"
  | "numberedList"
  | "align"
  | "clearFormatting";

export type SlateEditorProps = {
  label?: string;
  readOnly?: boolean;
  compact?: boolean;
  tools?: readonly SlateToolName[];
  /** Inside a card that already draws the border and padding. */
  embedded?: boolean;
  assetActions?: ReactNode;
  value: Descendant[];
  onChangeAction: (value: Descendant[]) => void;
};

export type ToolbarProps = {
  onToggleCodeViewAction: () => void;
  isCodeView: boolean;
  tools: readonly SlateToolName[];
  children?: ReactNode;
  assetActions?: ReactNode;
};
