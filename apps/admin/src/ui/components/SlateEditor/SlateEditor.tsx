import { useId, useMemo } from "react";
import { createEditor, type Descendant } from "slate";
import { withHistory } from "slate-history";
import { Slate, withReact } from "slate-react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { DEFAULT_SLATE_TOOLS, EMPTY_SLATE_VALUE } from "./slate.constants";
import { withVoidEmbeds } from "./slate.embed";
import { SlateCodeView } from "./SlateCodeView";
import { SlateContent } from "./SlateContent";
import styles from "./SlateEditor.module.css";
import { SlateLinkActions } from "./SlateLinkActions";
import SlateToolbar from "./SlateToolbar";
import { useCodeView } from "./use-code-view";

import type { SlateEditorProps } from "./slate.types";

export default function SlateEditor({
  label: providedLabel,
  readOnly = false,
  compact = false,
  tools = DEFAULT_SLATE_TOOLS,
  embedded = false,
  assetActions,
  value,
  onChangeAction,
}: SlateEditorProps) {
  const translate = useTranslations();
  const label = providedLabel ?? translate("content.body");
  const codeId = useId();
  const editor = useMemo(
    () => withHistory(withReact(withVoidEmbeds(createEditor()))),
    [],
  );
  const codeView = useCodeView(editor);
  const safeValue: Descendant[] = value?.length ? value : EMPTY_SLATE_VALUE;

  return (
    <div
      className={
        embedded ? `${styles.editor} ${styles.embedded}` : styles.editor
      }
    >
      <Slate
        editor={editor}
        initialValue={safeValue}
        onValueChange={onChangeAction}
      >
        <SlateToolbar
          onToggleCodeViewAction={codeView.toggle}
          isCodeView={codeView.isCodeView}
          tools={tools}
          assetActions={
            !codeView.isCodeView && !readOnly ? assetActions : undefined
          }
        >
          {!codeView.isCodeView && !readOnly && <SlateLinkActions />}
        </SlateToolbar>

        {codeView.isCodeView ? (
          <SlateCodeView
            codeId={codeId}
            editor={editor}
            readOnly={readOnly}
            codeDraft={codeView.codeDraft}
            codeError={codeView.codeError}
            onDraftChangeAction={codeView.setCodeDraft}
            onErrorAction={codeView.setCodeError}
            onChangeAction={onChangeAction}
          />
        ) : (
          <div>
            <SlateContent readOnly={readOnly} label={label} compact={compact} />
          </div>
        )}
      </Slate>
    </div>
  );
}
