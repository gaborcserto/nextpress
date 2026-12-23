import { useState } from "react";

import type { ReactEditor } from "slate-react";

import type { CodeError } from "./SlateCodeView";

/** The editor's two views: rich text, and the JSON of the document. Entering the JSON view copies the document. */
export function useCodeView(editor: ReactEditor) {
  const [isCodeView, setIsCodeView] = useState(false);
  const [codeDraft, setCodeDraft] = useState("");
  const [codeError, setCodeError] = useState<CodeError | null>(null);

  function toggle() {
    if (!isCodeView) {
      setCodeDraft(JSON.stringify(editor.children, null, 2));
      setCodeError(null);
    }

    setIsCodeView((previous) => !previous);
  }

  return {
    isCodeView,
    codeDraft,
    setCodeDraft,
    codeError,
    setCodeError,
    toggle,
  };
}
