import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { homepagePublicationMessage } from "./homepage-notice";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { usePrivateDraft } from "../private-drafts/usePrivateDraft";

import type { WorkingPatch } from "@nextpress/shared/working-aggregate";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { PageFormValues, PostFormValues } from "./contracts";
import type { RecordSaveOutcome } from "./record-save";
import type { PrivateEditing } from "../private-drafts/usePrivateDraft";
import type { PublicationFields } from "../publication/publication-status";

export type FormValues = PageFormValues | PostFormValues;

type EditorSubmission<T> = {
  form: T;
  setForm: Dispatch<SetStateAction<T>>;
  submitting: boolean;
  privateEditing?: PrivateEditing;
  formPatch: (values: T) => WorkingPatch;
  onSubmitAction: (values: T) => RecordSaveOutcome | Promise<RecordSaveOutcome>;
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
  const [savedNotice, setSavedNotice] = useState<AdminMessageKey | null>(null);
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
    setSavedNotice,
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
      savedNotice,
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
  setSavedNotice,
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
  setSavedNotice: Dispatch<SetStateAction<AdminMessageKey | null>>;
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
    setSavedNotice(null);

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

    setSavedNotice(
      outcome === true
        ? null
        : homepagePublicationMessage(outcome.homepagePublication),
    );
    markSaved(saved);
    setSavedPublication({
      status: saved.status,
      publishedAt: saved.publishedAt,
    });
  };
}

/**
 * Applies the server's normalized values to the form and returns the saved state. A plain `true`
 * means the submitted values were stored as they are. A Homepage publish that removed references
 * returns the composition it stored; the editor adopts it only while the composition is still the one
 * that was submitted, so a newer edit is never overwritten.
 */
function commitOutcome<T extends FormValues>(
  form: T,
  setForm: Dispatch<SetStateAction<T>>,
  outcome: Exclude<RecordSaveOutcome, false>,
): T {
  if (outcome === true) {
    return form;
  }

  const { homepageComposition, homepagePublication, ...publication } = outcome;
  const storedComposition =
    homepagePublicationMessage(homepagePublication) && homepageComposition
      ? homepageComposition
      : null;

  setForm((current) => {
    const merged = keepNewerPublication(current, form, {
      ...form,
      ...publication,
    });

    return storedComposition && sameComposition(current, form)
      ? { ...merged, homepageComposition: storedComposition }
      : merged;
  });

  return storedComposition
    ? { ...form, ...publication, homepageComposition: storedComposition }
    : { ...form, ...publication };
}

function sameComposition(left: FormValues, right: FormValues) {
  return (
    JSON.stringify(left.homepageComposition ?? null) ===
    JSON.stringify(right.homepageComposition ?? null)
  );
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
  savedNotice,
}: {
  translate: (key: AdminMessageKey) => string;
  savedPublication: PublicationFields | null;
  submitting: boolean;
  saveFailed: boolean;
  dirty: boolean;
  savedNotice: AdminMessageKey | null;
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

  if (savedNotice) {
    return translate(savedNotice);
  }

  return savedPublication
    ? translate("drafts.saved")
    : translate("content.noUnsavedChanges");
}
