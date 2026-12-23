import { EditorScaffold } from "@/features/content/editor/EditorScaffold";
import { useTranslations } from "@/lib/i18n/use-translations";

import { PageAsideFields, PageMainFields } from "./PageFormSections";
import { usePageForm } from "./use-page-form";

import type { PageFormProps } from "./PageForm.types";

export default function PageForm({
  privateEditing,
  contentId,
  initial,
  onSubmitAction,
  submitting = false,
  submitLabel: providedSubmitLabel,
  loadTagOptionsAction,
  createTagAction,
  sidebarTitle,
}: PageFormProps) {
  const translate = useTranslations();
  const state = usePageForm({
    initial,
    contentId,
    privateEditing,
    submitting,
    onSubmitAction,
  });
  const editing = Boolean(privateEditing);

  return (
    <EditorScaffold
      kind="pages"
      title={sidebarTitle ?? translate("pages.page")}
      entityId={state.entityId}
      initial={initial}
      values={state.form}
      homepageDraft={state.homepage.homepageDraft}
      submission={state.submission}
      privateEditing={editing}
      submitting={submitting}
      submitLabel={providedSubmitLabel ?? translate("general.actions.save")}
      main={
        <PageMainFields
          state={state}
          privateEditing={editing}
          contentId={contentId}
        />
      }
      aside={
        <PageAsideFields
          state={state}
          privateEditing={editing}
          loadTagOptionsAction={loadTagOptionsAction}
          createTagAction={createTagAction}
        />
      }
    />
  );
}
