import { RichBlocksSchema } from "@nextpress/shared/content";
import { Editor, Transforms, type Descendant } from "slate";

import { useTranslations } from "@/lib/i18n/use-translations";

import type { ReactEditor } from "slate-react";

export type CodeError = "editor.invalidDocument" | "editor.invalidJson";

/**
 * Replaces the whole document with JSON from the code view. Invalid JSON and documents that fail the
 * rich-block schema are reported, and leave the editor unchanged.
 */
function applySlateJson(
  editor: ReactEditor,
  text: string,
  onChangeAction: (value: Descendant[]) => void,
): CodeError | null {
  try {
    const result = RichBlocksSchema.safeParse(JSON.parse(text));

    if (!result.success) {
      return "editor.invalidDocument";
    }

    const parsed = result.data;
    Transforms.deselect(editor);
    Editor.withoutNormalizing(editor, () => {
      for (let index = editor.children.length - 1; index >= 0; index--) {
        Transforms.removeNodes(editor, { at: [index] });
      }

      Transforms.insertNodes(editor, parsed, { at: [0] });
    });
    onChangeAction(parsed);

    return null;
  } catch {
    return "editor.invalidJson";
  }
}

/** The JSON view of the document: a textarea that applies valid edits as the author types. */
export function SlateCodeView({
  codeId,
  editor,
  readOnly,
  codeDraft,
  codeError,
  onDraftChangeAction,
  onErrorAction,
  onChangeAction,
}: {
  codeId: string;
  editor: ReactEditor;
  readOnly: boolean;
  codeDraft: string;
  codeError: CodeError | null;
  onDraftChangeAction: (draft: string) => void;
  onErrorAction: (error: CodeError | null) => void;
  onChangeAction: (value: Descendant[]) => void;
}) {
  const translate = useTranslations();

  return (
    <div className="p-3">
      <label className="label" htmlFor={codeId}>
        <span className="label-text">Slate JSON</span>
      </label>

      <textarea
        readOnly={readOnly}
        id={codeId}
        className="textarea w-full font-mono text-sm min-h-55"
        value={codeDraft}
        aria-invalid={Boolean(codeError)}
        aria-describedby={codeError ? `${codeId}-error` : undefined}
        onChange={(event) => {
          onDraftChangeAction(event.target.value);
          onErrorAction(
            applySlateJson(editor, event.target.value, onChangeAction),
          );
        }}
      />
      {codeError && (
        <p
          id={`${codeId}-error`}
          role="alert"
          className="mt-2 text-sm text-(--danger-text)"
        >
          {translate(codeError)}
        </p>
      )}
      <p className="text-xs opacity-70 mt-2">{translate("editor.jsonHint")}</p>
    </div>
  );
}
