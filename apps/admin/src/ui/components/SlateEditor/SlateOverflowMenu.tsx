import { BsThreeDots } from "react-icons/bs";
import { useSlate } from "slate-react";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

import { ICON_SIZE } from "./slate.constants";
import {
  clearInlineFormatting,
  getActiveAlign,
  isBlockActive,
  isMarkActive,
  setAlign,
  toggleBlock,
  toggleMark,
} from "./slate.utils";

import type { Align } from "./slate.d";
import type { SlateToolName } from "./slate.types";

const alignments = [
  { value: "left", label: "alignLeft" },
  { value: "center", label: "alignCenter" },
  { value: "right", label: "alignRight" },
  { value: "justify", label: "justify" },
] as const satisfies readonly {
  value: Align;
  label: "alignLeft" | "alignCenter" | "alignRight" | "justify";
}[];

/** Formatting that does not fit the toolbar, grouped in one menu. */
export function OverflowFormatMenu({
  tools,
}: {
  tools: readonly SlateToolName[];
}) {
  const translate = useTranslations();
  const menuLabel = translate("editor.moreFormatting");

  const has = (tool: SlateToolName) => tools.includes(tool);

  return (
    <Dropdown>
      <DropdownTrigger ariaLabel={menuLabel} className="admin-button-square">
        <BsThreeDots size={ICON_SIZE} aria-hidden="true" />
      </DropdownTrigger>
      <DropdownMenu aria-label={menuLabel}>
        <OverflowMarks has={has} />
        <OverflowBlocks has={has} />
      </DropdownMenu>
    </Dropdown>
  );
}

function OverflowMarks({ has }: { has: (tool: SlateToolName) => boolean }) {
  const translate = useTranslations();
  const editor = useSlate();

  return (
    <>
      {has("underline") && (
        <DropdownItem
          itemKey="underline"
          role="menuitemcheckbox"
          aria-checked={isMarkActive(editor, "underline")}
          onClick={() => toggleMark(editor, "underline")}
        >
          {translate("editor.underline")}
        </DropdownItem>
      )}
      {has("strikethrough") && (
        <DropdownItem
          itemKey="strikethrough"
          role="menuitemcheckbox"
          aria-checked={isMarkActive(editor, "strikethrough")}
          onClick={() => toggleMark(editor, "strikethrough")}
        >
          {translate("editor.strikethrough")}
        </DropdownItem>
      )}
    </>
  );
}

function OverflowBlocks({ has }: { has: (tool: SlateToolName) => boolean }) {
  const translate = useTranslations();
  const editor = useSlate();
  const activeAlign = getActiveAlign(editor);

  return (
    <>
      {has("numberedList") && (
        <DropdownItem
          itemKey="numbered-list"
          role="menuitemcheckbox"
          aria-checked={isBlockActive(editor, "numbered-list")}
          onClick={() => toggleBlock(editor, "numbered-list")}
        >
          {translate("editor.numberedList")}
        </DropdownItem>
      )}
      {has("align") &&
        alignments.map(({ value, label }) => (
          <DropdownItem
            key={value}
            itemKey={`align-${value}`}
            role="menuitemradio"
            aria-checked={activeAlign === value}
            onClick={() => setAlign(editor, value)}
          >
            {translate(`editor.${label}`)}
          </DropdownItem>
        ))}
      {has("clearFormatting") && (
        <DropdownItem
          itemKey="clear-formatting"
          onClick={() => clearInlineFormatting(editor)}
        >
          {translate("editor.clearFormatting")}
        </DropdownItem>
      )}
    </>
  );
}
