import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { useUnsavedChanges } from "./useUnsavedChanges";
import { usePrivateDraft } from "../private-drafts/usePrivateDraft";

import type { WorkingPatch } from "@nextpress/shared/working-aggregate";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import type { PageFormValues, PostFormValues } from "./contracts";
import type { LegacySaveOutcome } from "./legacy-editor";
import type { PrivateEditing } from "../private-drafts/usePrivateDraft";
import type { PublicationFields } from "../publication/publication-status";

type FormValues = PageFormValues | PostFormValues;

type EditorSubmission<T> = {
  form: T;
  setForm: Dispatch<SetStateAction<T>>;
  submitting: boolean;
  privateEditing?: PrivateEditing;
  formPatch: (values: T) => WorkingPatch;
  onSubmitAction: (values: T) => LegacySaveOutcome | Promise<LegacySaveOutcome>;
};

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
  const [fieldErrors, setFieldErrors] = useState<{
    title?: "content.titleRequired";
    slug?: "content.slugRequired";
  }>({});

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitting) {
      return;
    }

    const errors = {
      ...(form.title.trim() ? {} : { title: "content.titleRequired" as const }),
      ...(form.slug.trim() ? {} : { slug: "content.slugRequired" as const }),
    };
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

    const saved = outcome === true ? form : { ...form, ...outcome };

    if (outcome !== true) {
      setForm((current) => ({
        ...current,
        status: current.status === form.status ? saved.status : current.status,
        publishedAt:
          current.publishedAt === form.publishedAt
            ? saved.publishedAt
            : current.publishedAt,
      }));
    }

    unsaved.markSaved(saved);
    setSavedPublication({
      status: saved.status,
      publishedAt: saved.publishedAt,
    });
  };

  let saveStatus = savedPublication
    ? translate("drafts.saved")
    : translate("content.noUnsavedChanges");

  if (submitting) {
    saveStatus = translate("content.saving");
  } else if (saveFailed) {
    saveStatus = translate("content.saveFailed");
  } else if (unsaved.dirty) {
    saveStatus = translate("settings.unsaved");
  }

  const clearFieldError = (field: keyof typeof fieldErrors) => {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  return {
    privateDraft,
    unsaved,
    handleSubmit,
    fieldErrors: {
      title: fieldErrors.title && translate(fieldErrors.title),
      slug: fieldErrors.slug && translate(fieldErrors.slug),
    },
    clearFieldError,
    saveStatus,
    savedPublication,
  };
}
