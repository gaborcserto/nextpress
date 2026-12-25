import {
  Editor,
  Element,
  Range,
  Transforms,
  type Node,
  type Path,
} from "slate";
import { HistoryEditor } from "slate-history";

import type { RichBlock } from "@nextpress/shared/content";
import type { EmbedAlignment, EmbedReference } from "@nextpress/shared/embeds";

export type EmbedElement = Extract<RichBlock, { type: "embed" }>;

export function isEmbedElement(node: Node): node is EmbedElement {
  return Element.isElement(node) && node.type === "embed";
}

/** Embeds are atomic: the caret never enters their stored reference, so an edit replaces the whole block. */
export function withVoidEmbeds<T extends Editor>(editor: T): T {
  const { isVoid } = editor;

  editor.isVoid = (element) => element.type === "embed" || isVoid(element);

  return editor;
}

/** The embed that holds the selection, with its path, or null when the caret is not inside one. */
export function selectedEmbed(editor: Editor) {
  if (!editor.selection) {
    return null;
  }

  const entry = Editor.above(editor, {
    at: editor.selection,
    match: isEmbedElement,
  });

  return entry ? { element: entry[0], path: entry[1] } : null;
}

/** The stored shape: identifiers and the canonical address only, never provider markup. */
export function embedElement(
  embed: EmbedReference,
  align: EmbedAlignment | undefined,
): EmbedElement {
  const children: [{ text: "" }] = [{ text: "" }];

  return {
    type: "embed",
    provider: embed.provider,
    kind: embed.kind,
    url: embed.url,
    contentId: embed.contentId,
    ...(align ? { align } : {}),
    children,
  };
}

export function insertEmbed(
  editor: Editor,
  savedRange: Range | null,
  element: EmbedElement,
): boolean {
  if (!HistoryEditor.isHistoryEditor(editor)) {
    return false;
  }

  const range = savedRange ?? editor.selection;

  if (
    !range ||
    !Editor.hasPath(editor, range.anchor.path) ||
    !Editor.hasPath(editor, range.focus.path)
  ) {
    return false;
  }

  HistoryEditor.withNewBatch(editor, () => {
    Transforms.select(editor, range);

    if (Range.isExpanded(range)) {
      Transforms.delete(editor);
    }

    Transforms.insertNodes(editor, element, { select: true });
  });

  return true;
}

export function replaceEmbed(
  editor: Editor,
  path: Path,
  element: EmbedElement,
): void {
  if (!HistoryEditor.isHistoryEditor(editor) || !Editor.hasPath(editor, path)) {
    return;
  }

  HistoryEditor.withNewBatch(editor, () => {
    Transforms.removeNodes(editor, { at: path });
    Transforms.insertNodes(editor, element, { at: path, select: true });
  });
}

export function removeEmbed(editor: Editor, path: Path): void {
  if (!Editor.hasPath(editor, path)) {
    return;
  }

  Transforms.removeNodes(editor, { at: path });
}
