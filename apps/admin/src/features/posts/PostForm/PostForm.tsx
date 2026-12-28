import { EditorScaffold } from "@/features/content/editor/EditorScaffold";
import { useTranslations } from "@/lib/i18n/use-translations";

import { PostAsideFields, PostMainFields } from "./PostFormSections";
import { usePostForm } from "./use-post-form";

import type { PostFormProps } from "./PostForm.types";

export default function PostForm({
  privateEditing,
  contentId,
  initial,
  onSubmitAction,
  submitting = false,
  submitLabel: providedSubmitLabel,
  loadTagOptionsAction,
  loadCategoryOptionsAction,
  createTagAction,
  sidebarTitle,
}: PostFormProps) {
  const translate = useTranslations();
  const { form, setField, submission, titleSlug, entityId } = usePostForm({
    initial,
    contentId,
    privateEditing,
    submitting,
    onSubmitAction,
  });
  const editing = Boolean(privateEditing);
  const contentKey = submission.privateDraft?.contentKey ?? 0;

  return (
    <EditorScaffold
      kind="posts"
      contentType="post"
      title={sidebarTitle ?? translate("dashboard.post")}
      entityId={entityId}
      initial={initial}
      values={form}
      submission={submission}
      privateEditing={editing}
      submitting={submitting}
      submitLabel={providedSubmitLabel ?? translate("posts.save")}
      main={
        <PostMainFields
          form={form}
          setField={setField}
          submission={submission}
          titleSlug={titleSlug}
          privateEditing={editing}
          contentKey={contentKey}
        />
      }
      aside={
        <PostAsideFields
          form={form}
          setField={setField}
          initial={initial}
          entityId={entityId}
          privateEditing={editing}
          privateDraft={submission.privateDraft}
          loadTagOptionsAction={loadTagOptionsAction}
          loadCategoryOptionsAction={loadCategoryOptionsAction}
          createTagAction={createTagAction}
        />
      }
    />
  );
}
