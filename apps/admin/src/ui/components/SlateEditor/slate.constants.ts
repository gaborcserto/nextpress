import type { SlateToolName } from "./slate.types";

export { EMPTY_SLATE_VALUE } from "@/features/content/editor/editor";

export const ICON_SIZE = 18;

export const DEFAULT_SLATE_TOOLS: readonly SlateToolName[] = [
  "blockType",
  "bold",
  "italic",
  "link",
  "inlineCode",
  "bulletedList",
  "quote",
  "image",
  "embed",
  "underline",
  "strikethrough",
  "align",
  "numberedList",
  "clearFormatting",
];

/** Rarely used tools that move behind the "more formatting" menu. */
export const OVERFLOW_SLATE_TOOLS: readonly SlateToolName[] = [
  "underline",
  "strikethrough",
  "align",
  "numberedList",
  "clearFormatting",
];
