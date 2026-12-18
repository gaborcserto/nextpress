"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { SlateEditor, EMPTY_SLATE_VALUE } from "@/ui/components/SlateEditor";

import type { PostIntroFieldsProps } from "./PostIntroFields.types";

/** Summaries are plain lead text, so they keep only inline emphasis and links. */
const SUMMARY_TOOLS = ["bold", "italic", "link"] as const;

export function PostIntroFields({
  disabled,
  excerpt,
  onExcerptChangeAction,
}: PostIntroFieldsProps) {
  const translate = useTranslations();

  const label = translate("posts.excerpt");

  return (
    <SlateEditor
      embedded
      compact
      tools={SUMMARY_TOOLS}
      readOnly={disabled}
      label={label}
      value={excerpt ?? EMPTY_SLATE_VALUE}
      onChangeAction={onExcerptChangeAction}
    />
  );
}
