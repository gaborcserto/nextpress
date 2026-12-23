import { slugify } from "@nextpress/shared/slugify";
import { useState } from "react";

import {
  buildInitialForm,
  getEntityId,
  normalizeSlateValue,
} from "@/features/content/editor/editor";
import { useTitleSlug } from "@/features/content/editor/use-title-slug";
import { useEditorSubmission } from "@/features/content/editor/useEditorSubmission";

import { postWorkingPatch } from "../post.client";

import type { PostFormProps, PostFormValues } from "./PostForm.types";

/** Post state, its save pipeline and the title-to-slug link; the view reads these and nothing else. */
export function usePostForm({
  initial,
  contentId,
  privateEditing,
  submitting,
  onSubmitAction,
}: Pick<
  PostFormProps,
  "initial" | "contentId" | "privateEditing" | "submitting" | "onSubmitAction"
>) {
  const [form, setForm] = useState<PostFormValues>(() => {
    const built = buildInitialForm(initial);

    return {
      ...built,
      excerpt: normalizeSlateValue(initial.excerpt),
      editorialLabel: initial.editorialLabel ?? null,
      content: normalizeSlateValue(initial.content),
    } as PostFormValues;
  });

  const setField = <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const submission = useEditorSubmission({
    form,
    setForm,
    submitting: submitting ?? false,
    privateEditing,
    formPatch: postWorkingPatch,
    onSubmitAction,
  });
  // A custom slug stays independent of the title; an auto-derived slug follows it.
  const titleSlug = useTitleSlug({
    setForm,
    initiallyCustomized:
      Boolean(initial.title) &&
      Boolean(initial.slug) &&
      initial.slug !== slugify(initial.title),
    clearFieldError: submission.clearFieldError,
  });

  return {
    form,
    setField,
    submission,
    titleSlug,
    entityId: contentId ?? getEntityId(initial),
  };
}
