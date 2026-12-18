"use client";

import { RichBlocksSchema } from "@nextpress/shared/content";
import Image from "next/image";
import { useCallback, useId, useMemo, useState } from "react";
import { createEditor, Editor, Transforms, type Descendant } from "slate";
import { withHistory } from "slate-history";
import {
  Slate,
  Editable,
  withReact,
  type RenderElementProps,
  type RenderLeafProps,
} from "slate-react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { DEFAULT_SLATE_TOOLS, EMPTY_SLATE_VALUE } from "./slate.constants";
import styles from "./SlateEditor.module.css";
import SlateToolbar, { SlateLinkActions } from "./SlateToolbar";

import type { CSSProperties } from "react";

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
  const editor = useMemo(() => withHistory(withReact(createEditor())), []);
  const [isCodeView, setIsCodeView] = useState(false);
  const [codeDraft, setCodeDraft] = useState("");
  const [codeError, setCodeError] = useState<
    "editor.invalidDocument" | "editor.invalidJson" | null
  >(null);

  const safeValue: Descendant[] = value?.length ? value : EMPTY_SLATE_VALUE;

  const renderElement = useCallback((props: RenderElementProps) => {
    const { attributes, children, element } = props;

    const style: CSSProperties = {
      textAlign: "align" in element ? element.align : undefined,
    };

    switch (element.type) {
      case "heading": {
        const level = element.level;

        if (level === 2) {
          return (
            <h2 {...attributes} style={style}>
              {children}
            </h2>
          );
        }

        if (level === 3) {
          return (
            <h3 {...attributes} style={style}>
              {children}
            </h3>
          );
        }

        if (level === 4) {
          return (
            <h4 {...attributes} style={style}>
              {children}
            </h4>
          );
        }

        if (level === 5) {
          return (
            <h5 {...attributes} style={style}>
              {children}
            </h5>
          );
        }

        return (
          <h6 {...attributes} style={style}>
            {children}
          </h6>
        );
      }
      case "blockquote":
        return (
          <blockquote
            {...attributes}
            style={style}
            className="border-s-4 border-(--surface-border) ps-4 italic"
          >
            {children}
          </blockquote>
        );
      case "bulleted-list":
        return (
          <ul {...attributes} style={style} className="list-disc ps-6">
            {children}
          </ul>
        );
      case "numbered-list":
        return (
          <ol {...attributes} style={style} className="list-decimal ps-6">
            {children}
          </ol>
        );
      case "list-item":
        return (
          <li {...attributes} style={style}>
            {children}
          </li>
        );
      case "code-block":
        return (
          <pre
            {...attributes}
            style={style}
            className="rounded-md border border-(--surface-border) bg-(--surface-subtle) p-3 overflow-auto"
          >
            <code>{children}</code>
          </pre>
        );
      case "image":
        return (
          <div {...attributes} contentEditable={false} className="my-4">
            <Image
              src={`/media/${element.mediaId}`}
              alt={element.alt}
              width={element.width ?? 800}
              height={element.height ?? 600}
              unoptimized
              sizes="100vw"
              className="max-h-160 max-w-full rounded-(--radius-control) object-contain"
            />
            {children}
          </div>
        );
      default:
        return (
          <p {...attributes} style={style}>
            {children}
          </p>
        );
    }
  }, []);

  const renderLeaf = useCallback((props: RenderLeafProps) => {
    const { attributes, children, leaf } = props;

    let out = children;

    if (leaf.bold) {
      out = <strong>{out}</strong>;
    }

    if (leaf.italic) {
      out = <em>{out}</em>;
    }

    if (leaf.underline) {
      out = <u>{out}</u>;
    }

    if (leaf.strikethrough) {
      out = <s>{out}</s>;
    }

    if (leaf.code) {
      out = (
        <code className="px-1 rounded bg-(--surface-subtle) border border-(--surface-border)">
          {out}
        </code>
      );
    }

    if (leaf.href) {
      return (
        <a
          {...attributes}
          href={leaf.href}
          className="underline text-(--accent-text)"
        >
          {out}
        </a>
      );
    }

    return <span {...attributes}>{out}</span>;
  }, []);

  const toggleCodeViewAction = () => {
    if (!isCodeView) {
      setCodeDraft(JSON.stringify(editor.children, null, 2));
      setCodeError(null);
    }

    setIsCodeView((previous) => !previous);
  };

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
          onToggleCodeViewAction={toggleCodeViewAction}
          isCodeView={isCodeView}
          tools={tools}
          assetActions={!isCodeView && !readOnly ? assetActions : undefined}
        >
          {!isCodeView && !readOnly && (
            <>
              <SlateLinkActions />
            </>
          )}
        </SlateToolbar>

        {isCodeView ? (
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
              onChange={(e) => {
                setCodeDraft(e.target.value);

                try {
                  const result = RichBlocksSchema.safeParse(
                    JSON.parse(e.target.value),
                  );

                  if (!result.success) {
                    setCodeError("editor.invalidDocument");

                    return;
                  }

                  const parsed = result.data;
                  Transforms.deselect(editor);
                  Editor.withoutNormalizing(editor, () => {
                    for (
                      let index = editor.children.length - 1;
                      index >= 0;
                      index--
                    ) {
                      Transforms.removeNodes(editor, { at: [index] });
                    }

                    Transforms.insertNodes(editor, parsed, { at: [0] });
                  });
                  onChangeAction(parsed);
                  setCodeError(null);
                } catch {
                  setCodeError("editor.invalidJson");
                }
              }}
            />
            {codeError && (
              <p
                id={`${codeId}-error`}
                role="alert"
                className="mt-2 text-sm text-(--danger-text)"
              >
                {codeError && translate(codeError)}
              </p>
            )}
            <p className="text-xs opacity-70 mt-2">
              {translate("editor.jsonHint")}
            </p>
          </div>
        ) : (
          <div>
            <Editable
              readOnly={readOnly}
              aria-label={label}
              placeholder={translate("editor.placeholder")}
              renderElement={renderElement}
              renderLeaf={renderLeaf}
              className={`${styles.content} ${compact ? styles.compact : ""} p-4 focus-visible:outline-2 focus-visible:outline-(--focus-color)`}
              style={{
                minHeight: compact ? "5rem" : "clamp(13rem, 34dvh, 24rem)",
              }}
            />
          </div>
        )}
      </Slate>
    </div>
  );
}
