import { useState } from "react";

import {
  buildInitialForm,
  getEntityId,
  normalizeSlateValue,
} from "@/features/content/editor/editor";
import { useTitleSlug } from "@/features/content/editor/use-title-slug";
import { useEditorSubmission } from "@/features/content/editor/useEditorSubmission";

import { pageWorkingPatch } from "../page.client";

import type { PageFormValues } from "@/features/content/editor/contracts";

import type { PageFormProps } from "./PageForm.types";

/** The listing selector writes the kind or the taxonomy; each keeps its own field type. */
function listingSelectionHandler(
  setField: <K extends keyof PageFormValues>(
    key: K,
    value: PageFormValues[K],
  ) => void,
) {
  return (
    key: "listingKind" | "listingTaxonomyId",
    value: PageFormValues["listingKind"] | PageFormValues["listingTaxonomyId"],
  ) => {
    if (key === "listingKind") {
      setField("listingKind", value as PageFormValues["listingKind"]);
    } else {
      setField(
        "listingTaxonomyId",
        value as PageFormValues["listingTaxonomyId"],
      );
    }
  };
}

/** Page state, its save pipeline, the title-to-slug link and the listing selector handler. */
export function usePageForm({
  initial,
  contentId,
  privateEditing,
  submitting,
  onSubmitAction,
}: Pick<
  PageFormProps,
  "initial" | "contentId" | "privateEditing" | "submitting" | "onSubmitAction"
>) {
  const [form, setForm] = useState<PageFormValues>(() => {
    const built = buildInitialForm(initial) as PageFormValues;

    return {
      ...built,
      content: normalizeSlateValue(built.content),
      // Only records that carry a search description keep the key; other layouts never edit it.
      ...(built.excerpt === undefined
        ? {}
        : { excerpt: normalizeSlateValue(built.excerpt) }),
    };
  });

  const setField = <K extends keyof PageFormValues>(
    key: K,
    value: PageFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const submission = useEditorSubmission({
    form,
    setForm,
    submitting: submitting ?? false,
    privateEditing,
    formPatch: pageWorkingPatch,
    onSubmitAction,
  });
  const titleSlug = useTitleSlug({
    setForm,
    initiallyCustomized: Boolean(initial.slug),
    clearFieldError: submission.clearFieldError,
  });
  const entityId = contentId ?? getEntityId(initial);

  const handleListingChange = listingSelectionHandler(setField);

  return {
    form,
    setForm,
    setField,
    submission,
    titleSlug,
    handleListingChange,
    entityId,
    initial,
  };
}
