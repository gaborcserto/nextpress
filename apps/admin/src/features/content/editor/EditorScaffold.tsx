import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives/Alert";
import { AdminPageColumns, AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { EditorActions } from "./EditorActions";
import LivePreview from "../LivePreview/LivePreview";
import {
  contentTypeLabels,
  PrivateDraftRecovery,
} from "../private-drafts/PrivateDraftRecovery";

import type { FormEvent, ReactNode } from "react";

import type { FormValues, useEditorSubmission } from "./useEditorSubmission";
import type { LivePreviewProps } from "../LivePreview/LivePreview";
import type { RecoveryContentType } from "../private-drafts/PrivateDraftRecovery";

type EditorSubmission<T extends FormValues> = ReturnType<
  typeof useEditorSubmission<T>
>;

/** The private draft state of the editor, as the submission reports it. */
export type EditorPrivateDraft = EditorSubmission<FormValues>["privateDraft"];

type EditorInitial = Parameters<typeof EditorActions>[0]["publication"] &
  NonNullable<LivePreviewProps["savedContent"]>;

/**
 * The page shell shared by the Homepage, Page and Post editors. While a saved private draft awaits
 * a decision, the recovery dialog sits over the editor, which stays inert and renders nothing that
 * can save.
 */
export type EditorScaffoldProps<T extends FormValues> = {
  kind: NonNullable<LivePreviewProps["kind"]>;
  /** Names the content in the recovery dialog's wording. */
  contentType: RecoveryContentType;
  title: string;
  entityId: string | undefined;
  initial: EditorInitial;
  values: LivePreviewProps["values"];
  homepageDraft?: LivePreviewProps["homepageDraft"];
  submission: EditorSubmission<T>;
  privateEditing: boolean;
  submitting: boolean;
  submitLabel: string;
  /** Where the revisions action leads when the record has its own history route. */
  revisionsHref?: string;
  main: ReactNode;
  aside: ReactNode;
};

export function EditorScaffold<T extends FormValues>({
  kind,
  contentType,
  title,
  entityId,
  initial,
  values,
  homepageDraft,
  submission,
  privateEditing,
  submitting,
  submitLabel,
  main,
  aside,
  revisionsHref,
}: EditorScaffoldProps<T>) {
  const translate = useTranslations();
  const { privateDraft, unsaved, handleSubmit } = submission;
  const recovering = privateDraft?.recovering === true;

  return (
    <>
      {privateDraft?.recovering && (
        <PrivateDraftRecovery draft={privateDraft} contentType={contentType} />
      )}
      <form
        id="admin-content-editor"
        onSubmit={recovering ? preventSubmit : handleSubmit}
        inert={recovering}
      >
        {unsaved.dialog}
        <AdminPageLayout title={title} workspace="editor">
          {privateDraft?.sourceChanged && !recovering && (
            <Alert
              message={translate("drafts.recovery.olderVersion.warning", {
                contentType: translate(contentTypeLabels[contentType]),
                action: translate("drafts.resetToLive"),
                history: translate("drafts.history"),
              })}
              status="warning"
            />
          )}
          <LivePreview
            kind={kind}
            id={entityId}
            savedContent={initial}
            privateSnapshot={privateDraft?.savedPreview}
            homepageDraft={homepageDraft}
            values={values}
            renderHeader={(preview) => (
              <EditorHeaderActions
                kind={kind}
                entityId={entityId}
                revisionsHref={revisionsHref}
                initial={initial}
                submission={submission}
                privateEditing={privateEditing}
                submitting={submitting}
                submitLabel={submitLabel}
                preview={preview}
              />
            )}
          >
            <fieldset
              inert={submitting && !privateEditing}
              className="contents"
            >
              <AdminPageColumns main={main} aside={aside} />
            </fieldset>
          </LivePreview>
        </AdminPageLayout>
      </form>
    </>
  );
}

// The form cannot submit while the recovery decision is open, whichever control triggers it.
function preventSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
}

/** Save, publish and cancel controls, with the revisions link for saved content. */
function EditorHeaderActions<T extends FormValues>({
  kind,
  entityId,
  revisionsHref,
  initial,
  submission,
  privateEditing,
  submitting,
  submitLabel,
  preview,
}: {
  kind: NonNullable<LivePreviewProps["kind"]>;
  entityId: string | undefined;
  revisionsHref: string | undefined;
  initial: EditorInitial;
  submission: EditorSubmission<T>;
  privateEditing: boolean;
  submitting: boolean;
  submitLabel: string;
  preview: ReactNode;
}) {
  const { privateDraft, unsaved, saveStatus, savedPublication } = submission;

  return (
    <EditorActions
      publication={privateDraft?.publicState ?? savedPublication ?? initial}
      saveStatus={saveStatus}
      submitLabel={submitLabel}
      // Only an existing record gates Save on pending changes. An older-version draft is also blocked
      // by the controller until it is reset or restored, so its Save stays disabled while the warning shows.
      saveDisabled={
        (Boolean(entityId) && !unsaved.dirty) ||
        privateDraft?.sourceChanged === true
      }
      saving={privateDraft ? privateDraft.phase === "saving" : submitting}
      revisionsHref={
        revisionsHref ??
        (entityId && !privateEditing
          ? `/admin/${kind}/${entityId}/revisions`
          : undefined)
      }
      privateDraft={privateDraft}
      preview={preview}
      onCancelAction={() => unsaved.requestNavigation(() => history.back())}
    />
  );
}
