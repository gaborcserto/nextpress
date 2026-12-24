import { AdminPageColumns, AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { EditorActions } from "./EditorActions";
import LivePreview from "../LivePreview/LivePreview";
import { PrivateDraftRecovery } from "../private-drafts/PrivateDraftStatus";

import type { ReactNode } from "react";

import type { FormValues, useEditorSubmission } from "./useEditorSubmission";
import type { LivePreviewProps } from "../LivePreview/LivePreview";

type EditorSubmission<T extends FormValues> = ReturnType<
  typeof useEditorSubmission<T>
>;

/** The private draft state of the editor, as the submission reports it. */
export type EditorPrivateDraft = EditorSubmission<FormValues>["privateDraft"];

type EditorInitial = Parameters<typeof EditorActions>[0]["publication"] &
  NonNullable<LivePreviewProps["savedContent"]>;

/**
 * The page shell shared by the Page and Post editors: a recovery screen while a private draft is
 * restored, otherwise the form with live preview, the action header and the two columns.
 */
export type EditorScaffoldProps<T extends FormValues> = {
  kind: NonNullable<LivePreviewProps["kind"]>;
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
  const { privateDraft, unsaved, handleSubmit } = submission;

  if (privateDraft?.recovering) {
    return (
      <AdminPageLayout title={title} workspace="editor">
        <PrivateDraftRecovery draft={privateDraft} />
      </AdminPageLayout>
    );
  }

  return (
    <form id="admin-content-editor" onSubmit={handleSubmit}>
      {unsaved.dialog}
      <AdminPageLayout title={title} workspace="editor">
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
          <fieldset inert={submitting && !privateEditing} className="contents">
            <AdminPageColumns main={main} aside={aside} />
          </fieldset>
        </LivePreview>
      </AdminPageLayout>
    </form>
  );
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
