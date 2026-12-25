import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BsCode,
  BsCodeSlash,
  BsImage,
  BsListUl,
  BsPlayBtn,
  BsQuote,
  BsTypeBold,
  BsTypeItalic,
} from "react-icons/bs";
import {
  Editor,
  Transforms,
  type PathRef,
  type Range,
  type RangeRef,
} from "slate";
import { ReactEditor, useSlate } from "slate-react";

import { MediaPicker } from "@/features/media/MediaPicker/MediaPicker";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";
import { Select } from "@/ui/primitives/Select";

import { insertRichAsset } from "./slate.assets";
import { ICON_SIZE, OVERFLOW_SLATE_TOOLS } from "./slate.constants";
import {
  embedElement,
  insertEmbed,
  removeEmbed,
  replaceEmbed,
  selectedEmbed,
  type EmbedElement,
} from "./slate.embed";
import {
  getBlockTypeChoice,
  isBlockActive,
  isMarkActive,
  parseBlockTypeChoice,
  setBlockTypeChoice,
  toggleBlock,
  toggleMark,
} from "./slate.utils";
import { SlateEmbedDialog, type EmbedDialogValue } from "./SlateEmbedDialog";
import { OverflowFormatMenu } from "./SlateOverflowMenu";
import styles from "./SlateToolbar.module.css";

import type { MediaAsset } from "@nextpress/shared/media";
import type { ReactNode } from "react";

import type { SlateToolName, ToolbarProps } from "./slate.types";

function SlateToolbarButton({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <AdminButton
      type="button"
      size="sm"
      variant={active ? "solid" : "ghost"}
      color={active ? "primary" : "default"}
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
      className="admin-button-square"
    >
      {children}
    </AdminButton>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className={styles.divider} />;
}

function BlockTypeSelect() {
  const translate = useTranslations();
  const editor = useSlate();

  return (
    <Select
      aria-label={translate("editor.blockType")}
      className={styles.blockType}
      value={getBlockTypeChoice(editor)}
      options={[
        { value: "paragraph", label: translate("editor.paragraph") },
        { value: "heading-2", label: translate("editor.headingTwo") },
        { value: "heading-3", label: translate("editor.headingThree") },
        { value: "heading-4", label: translate("editor.headingFour") },
      ]}
      onChangeAction={(value) => {
        const choice = parseBlockTypeChoice(value);

        if (choice) {
          setBlockTypeChoice(editor, choice);
        }
      }}
    />
  );
}

/** Inline marks and the link slot, the first group of the toolbar. */
function InlineTools({
  tools,
  children,
}: {
  tools: readonly SlateToolName[];
  children: ReactNode;
}) {
  const translate = useTranslations();
  const editor = useSlate();

  const has = (tool: SlateToolName) => tools.includes(tool);

  return (
    <>
      {has("bold") && (
        <SlateToolbarButton
          title={translate("editor.bold")}
          active={isMarkActive(editor, "bold")}
          onClick={() => toggleMark(editor, "bold")}
        >
          <BsTypeBold size={ICON_SIZE} />
        </SlateToolbarButton>
      )}

      {has("italic") && (
        <SlateToolbarButton
          title={translate("editor.italic")}
          active={isMarkActive(editor, "italic")}
          onClick={() => toggleMark(editor, "italic")}
        >
          <BsTypeItalic size={ICON_SIZE} />
        </SlateToolbarButton>
      )}

      {has("link") && children}

      {has("inlineCode") && (
        <SlateToolbarButton
          title={translate("editor.inlineCode")}
          active={isMarkActive(editor, "code")}
          onClick={() => toggleMark(editor, "code")}
        >
          <BsCodeSlash size={ICON_SIZE} />
        </SlateToolbarButton>
      )}
    </>
  );
}

/** Block structure, assets and the overflow menu. */
function BlockTools({
  tools,
  assetActions,
}: {
  tools: readonly SlateToolName[];
  assetActions: ToolbarProps["assetActions"];
}) {
  const translate = useTranslations();
  const editor = useSlate();

  const has = (tool: SlateToolName) => tools.includes(tool);
  const overflowTools = OVERFLOW_SLATE_TOOLS.filter(has);

  return (
    <>
      {has("bulletedList") && (
        <SlateToolbarButton
          title={translate("editor.bulletedList")}
          active={isBlockActive(editor, "bulleted-list")}
          onClick={() => toggleBlock(editor, "bulleted-list")}
        >
          <BsListUl size={ICON_SIZE} />
        </SlateToolbarButton>
      )}

      {has("quote") && (
        <SlateToolbarButton
          title={translate("editor.quote")}
          active={isBlockActive(editor, "blockquote")}
          onClick={() => toggleBlock(editor, "blockquote")}
        >
          <BsQuote size={ICON_SIZE} />
        </SlateToolbarButton>
      )}

      {has("image") && <SlateInsertFileAction />}
      {has("embed") && <SlateEmbedAction />}
      {assetActions}

      {overflowTools.length > 0 && (
        <>
          <ToolbarDivider />
          <OverflowFormatMenu tools={overflowTools} />
        </>
      )}
    </>
  );
}

export default function SlateToolbar({
  onToggleCodeViewAction,
  isCodeView,
  tools,
  children,
  assetActions,
}: ToolbarProps) {
  const translate = useTranslations();

  const has = (tool: SlateToolName) => tools.includes(tool);
  const codeViewLabel = isCodeView
    ? translate("revisions.backToEditor")
    : "JSON code view";

  return (
    <div className={styles.toolbar}>
      <div className={styles.group}>
        {has("blockType") && <BlockTypeSelect />}
        {has("blockType") && has("bold") && <ToolbarDivider />}

        <InlineTools tools={tools}>{children}</InlineTools>

        {(has("bulletedList") ||
          has("quote") ||
          has("image") ||
          has("embed")) && <ToolbarDivider />}

        <BlockTools tools={tools} assetActions={assetActions} />
      </div>

      <div className={styles.end}>
        <AdminButton
          type="button"
          size="sm"
          variant={isCodeView ? "solid" : "ghost"}
          color={isCodeView ? "primary" : "default"}
          aria-label={codeViewLabel}
          aria-pressed={isCodeView}
          onMouseDown={(e) => {
            e.preventDefault();
          }}
          onClick={onToggleCodeViewAction}
        >
          <BsCode size={ICON_SIZE} aria-hidden="true" />
          <span>JSON</span>
        </AdminButton>
      </div>
    </div>
  );
}

/** Opens the media picker for the current selection and inserts the chosen asset there. */
function SlateInsertFileAction() {
  const editor = useSlate();
  const text = useTranslations("media");
  const selection = useRef<RangeRef | null>(null);
  const [open, setOpen] = useState(false);
  const label = text("insertFile");

  useEffect(
    () => () => {
      selection.current?.unref();
    },
    [],
  );

  function openPicker() {
    const range =
      editor.selection ?? Editor.range(editor, Editor.end(editor, []));
    selection.current?.unref();
    selection.current = Editor.rangeRef(editor, range, { affinity: "inward" });
    setOpen(true);
  }

  function insert(asset: MediaAsset) {
    const range = selection.current?.unref() ?? editor.selection;
    selection.current = null;

    insertRichAsset(editor, range, asset);

    setOpen(false);
    requestAnimationFrame(() => ReactEditor.focus(editor));
  }

  function cancel() {
    const range = selection.current?.unref();
    selection.current = null;
    setOpen(false);

    if (range && Editor.hasPath(editor, range.anchor.path)) {
      Transforms.select(editor, range);
    }

    requestAnimationFrame(() => ReactEditor.focus(editor));
  }

  return (
    <>
      <SlateToolbarButton title={label} onClick={openPicker}>
        <BsImage size={ICON_SIZE} aria-hidden="true" />
      </SlateToolbarButton>
      {open && (
        <MediaPicker
          mode="mixed"
          title={label}
          uploadLabel={text("uploadFilesTab")}
          onCancel={cancel}
          onConfirm={(assets) => {
            const asset = assets[0];

            if (asset) {
              insert(asset);
            }
          }}
        />
      )}
    </>
  );
}

type EmbedTarget =
  | { mode: "insert"; range: RangeRef }
  | { mode: "edit"; path: PathRef; element: EmbedElement };

/** Opens the embed dialog for a new embed at the selection, or for the embed that holds the selection. */
function SlateEmbedAction() {
  const editor = useSlate();
  const translate = useTranslations("embed");
  const [target, setTarget] = useState<EmbedTarget | null>(null);

  function openDialog() {
    const selected = selectedEmbed(editor);

    if (selected) {
      setTarget({
        mode: "edit",
        path: Editor.pathRef(editor, selected.path),
        element: selected.element,
      });

      return;
    }

    const range =
      editor.selection ?? Editor.range(editor, Editor.end(editor, []));
    setTarget({
      mode: "insert",
      range: Editor.rangeRef(editor, range, { affinity: "inward" }),
    });
  }

  function finish() {
    setTarget(null);
    requestAnimationFrame(() => ReactEditor.focus(editor));
  }

  function confirm({ embed, align }: EmbedDialogValue) {
    if (!target) {
      return;
    }

    const element = embedElement(embed, align);

    if (target.mode === "edit") {
      const path = target.path.unref();

      if (path) {
        replaceEmbed(editor, path, element);
      }
    } else {
      insertEmbed(editor, target.range.unref(), element);
    }

    finish();
  }

  function remove() {
    if (target?.mode !== "edit") {
      return;
    }

    const path = target.path.unref();

    if (path) {
      removeEmbed(editor, path);
    }

    finish();
  }

  function cancel() {
    if (!target) {
      return;
    }

    if (target.mode === "edit") {
      target.path.unref();
    } else {
      const range: Range | null = target.range.unref();

      if (range && Editor.hasPath(editor, range.anchor.path)) {
        Transforms.select(editor, range);
      }
    }

    finish();
  }

  return (
    <>
      <SlateToolbarButton title={translate("action")} onClick={openDialog}>
        <BsPlayBtn size={ICON_SIZE} aria-hidden="true" />
      </SlateToolbarButton>
      {/* The editor's own form wraps the toolbar. The dialog's form must not be nested in it, so it is portalled to the body. */}
      {target &&
        createPortal(
          <SlateEmbedDialog
            current={target.mode === "edit" ? target.element : null}
            onCancel={cancel}
            onConfirm={confirm}
            onRemove={target.mode === "edit" ? remove : undefined}
          />,
          document.body,
        )}
    </>
  );
}
