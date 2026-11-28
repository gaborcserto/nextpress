"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { SlateEditor, EMPTY_SLATE_VALUE } from "@/ui/components/SlateEditor";
import { Field } from "@/ui/primitives";

import type { PostIntroFieldsProps } from "./PostIntroFields.types";

export function PostIntroFields({
  disabled,
  excerpt,
  onExcerptChangeAction,
}: PostIntroFieldsProps) {
  const translate = useTranslations();

  const label = translate("posts.excerpt");

  return (
    <Field>
      <SlateEditor
        compact
        readOnly={disabled}
        label={label}
        value={excerpt ?? EMPTY_SLATE_VALUE}
        onChangeAction={onExcerptChangeAction}
      />
    </Field>
  );
}
