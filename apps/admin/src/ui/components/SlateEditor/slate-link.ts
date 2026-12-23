import {
  Editor,
  Range,
  Transforms,
  type BaseEditor,
  type RangeRef,
} from "slate";
import { HistoryEditor } from "slate-history";
import { ReactEditor } from "slate-react";

type LinkEditor = BaseEditor & ReactEditor;

/**
 * The range a link command acts on: the selection, or the whole link text when the caret is inside a
 * link without a selection.
 */
export function linkRangeOf(editor: LinkEditor, href: string | undefined) {
  const range = editor.selection;

  if (!range || Range.isExpanded(range) || !href) {
    return range;
  }

  return Editor.range(editor, range.anchor.path);
}

/** Puts the saved range back and marks it as a link in one undo step. */
export function applyLinkMark(
  editor: LinkEditor,
  range: RangeRef["current"],
  href: string,
) {
  if (range && HistoryEditor.isHistoryEditor(editor)) {
    Transforms.select(editor, range);
    HistoryEditor.withNewBatch(editor, () => {
      Editor.addMark(editor, "href", href);
    });
  }
}

/** Removes the link mark from the link under the caret, as one undo step. */
export function removeLinkMark(editor: LinkEditor, range: Range | null) {
  if (range && HistoryEditor.isHistoryEditor(editor)) {
    Transforms.select(editor, range);
    HistoryEditor.withNewBatch(editor, () => {
      Editor.removeMark(editor, "href");
    });
    ReactEditor.focus(editor);
  }
}
