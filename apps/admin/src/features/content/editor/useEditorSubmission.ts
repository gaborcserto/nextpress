import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { useUnsavedChanges } from "./useUnsavedChanges";
import { usePrivateDraft } from "../private-drafts/usePrivateDraft";

import type { WorkingPatch } from "@nextpress/shared/working-aggregate";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { PageFormValues, PostFormValues } from "./contracts";
import type { LegacySaveOutcome } from "./legacy-editor";
import type { PrivateEditing } from "../private-drafts/usePrivateDraft";
import type { PublicationFields } from "../publication/publication-status";

export type FormValues = PageFormValues | PostFormValues;

type EditorSubmission<T> = {
  form: T;
  setForm: Dispatch<SetStateAction<T>>;
  submitting: boolean;
  privateEditing?: PrivateEditing;
  formPatch: (values: T) => WorkingPatch;
  onSubmitAction: (values: T) => LegacySaveOutcome | Promise<LegacySaveOutcome>;
};

type FieldErrorKey = "title" | "slug";
type FieldErrors = Partial<
  Record<FieldErrorKey, "content.titleRequired" | "content.slugRequired">
>;

export function useEditorSubmission<T extends FormValues>({
  form,
  setForm,
  submitting,
  privateEditing,
  formPatch,
  onSubmitAction,
}: EditorSubmission<T>) {
  const translate = useTranslations();
  const privateDraft = usePrivateDraft(
    form,
    setForm,
    formPatch,
    privateEditing,
  );
  const unsaved = useUnsavedChanges(form, false, privateDraft?.dirty);
  const [savedPublication, setSavedPublication] =
    useState<PublicationFields | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const handleSubmit = useSubmitHandler({
    form,
    setForm,
    submitting,
    privateDraft,
    onSubmitAction,
    markSaved: unsaved.markSaved,
    setFieldErrors,
    setSaveFailed,
    setSavedPublication,
  });

  const clearFieldError = (field: FieldErrorKey) => {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  return {
    privateDraft,
    unsaved,
    handleSubmit,
    fieldErrors: translateFieldErrors(fieldErrors, translate),
    clearFieldError,
    saveStatus: editorSaveStatus({
      translate,
      savedPublication,
      submitting,
      saveFailed,
      dirty: unsaved.dirty,
    }),
    savedPublication,
  };
}

function useSubmitHandler<T extends FormValues>({
  form,
  setForm,
  submitting,
  privateDraft,
  onSubmitAction,
  markSaved,
  setFieldErrors,
  setSaveFailed,
  setSavedPublication,
}: {
  form: T;
  setForm: Dispatch<SetStateAction<T>>;
  submitting: boolean;
  privateDraft: { save: () => Promise<unknown> } | null;
  onSubmitAction: EditorSubmission<T>["onSubmitAction"];
  markSaved: (saved: T) => void;
  setFieldErrors: Dispatch<SetStateAction<FieldErrors>>;
  setSaveFailed: Dispatch<SetStateAction<boolean>>;
  setSavedPublication: Dispatch<SetStateAction<PublicationFields | null>>;
}) {
  return async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitting) {
      return;
    }

    const errors = requiredFieldErrors(form);
    setFieldErrors(errors);

    if (Object.keys(errors).length) {
      return;
    }

    setSaveFailed(false);

    if (privateDraft) {
      await privateDraft.save();

      return;
    }

    const outcome = await onSubmitAction(form);

    if (!outcome) {
      setSaveFailed(true);

      return;
    }

    const saved = commitOutcome(form, setForm, outcome);

    markSaved(saved);
    setSavedPublication({
      status: saved.status,
      publishedAt: saved.publishedAt,
    });
  };
}

/**
 * Applies the server's normalized values to the form and returns the saved state. A plain `true`
 * means the submitted values were stored as they are.
 */
function commitOutcome<T extends FormValues>(
  form: T,
  setForm: Dispatch<SetStateAction<T>>,
  outcome: Exclude<LegacySaveOutcome, false>,
): T {
  if (outcome === true) {
    return form;
  }

  setForm((current) =>
    keepNewerPublication(current, form, { ...form, ...outcome }),
  );

  return { ...form, ...outcome };
}

function translateFieldErrors(
  errors: FieldErrors,
  translate: (key: AdminMessageKey) => string,
) {
  return {
    title: errors.title && translate(errors.title),
    slug: errors.slug && translate(errors.slug),
  };
}

function requiredFieldErrors(form: FormValues): FieldErrors {
  return {
    ...(form.title.trim() ? {} : { title: "content.titleRequired" as const }),
    ...(form.slug.trim() ? {} : { slug: "content.slugRequired" as const }),
  };
}

/**
 * The server may normalize status and publication time. Those fields are written back only when the
 * user has not changed them since submit, so a newer edit is never overwritten.
 */
function keepNewerPublication<T extends FormValues>(
  current: T,
  submitted: T,
  saved: T,
): T {
  return {
    ...current,
    status: current.status === submitted.status ? saved.status : current.status,
    publishedAt:
      current.publishedAt === submitted.publishedAt
        ? saved.publishedAt
        : current.publishedAt,
  };
}

function editorSaveStatus({
  translate,
  savedPublication,
  submitting,
  saveFailed,
  dirty,
}: {
  translate: (key: AdminMessageKey) => string;
  savedPublication: PublicationFields | null;
  submitting: boolean;
  saveFailed: boolean;
  dirty: boolean;
}) {
  if (submitting) {
    return translate("content.saving");
  }

  if (saveFailed) {
    return translate("content.saveFailed");
  }

  if (dirty) {
    return translate("settings.unsaved");
  }

  return savedPublication
    ? translate("drafts.saved")
    : translate("content.noUnsavedChanges");
}
