import { pageLayouts } from "@nextpress/shared/content";
import { useState } from "react";

import {
  buildInitialForm,
  getEntityId,
  normalizeSlateValue,
} from "@/features/content/editor/editor";
import { useTitleSlug } from "@/features/content/editor/use-title-slug";
import { useEditorSubmission } from "@/features/content/editor/useEditorSubmission";

import { pageWorkingPatch } from "../page.client";
import { usePageHomepage } from "./use-page-homepage";

import type { PageFormValues } from "@/features/content/editor/contracts";

import type { PageFormProps } from "./PageForm.types";

/** A system page keeps its type; the posts listing page also keeps its URL. */
function pageProtection(
  initial: PageFormProps["initial"],
  entityId: string | undefined,
) {
  const saved = Boolean(entityId);
  const postsListing =
    initial.type === pageLayouts.posts && initial.slug === "posts";

  return {
    protectedSlug: saved && postsListing,
    protectedType: saved && (initial.type === pageLayouts.home || postsListing),
  };
}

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
  const isHomePage = form.type === pageLayouts.home;
  const homepage = usePageHomepage(form, isHomePage);

  return {
    form,
    setForm,
    setField,
    submission,
    titleSlug,
    handleListingChange,
    entityId,
    initial,
    isHomePage,
    homepage,
    ...pageProtection(initial, entityId),
  };
}
