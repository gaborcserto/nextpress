"use client";

import { PrivateDraftBoundary } from "@/features/content/private-drafts/PrivateDraftBoundary";
import {
  createTagAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { ApiRequestError } from "@/lib/api/client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { usePostEditor } from "./PostEditorScreen.hooks";
import { PostForm } from "../PostForm";

import type { PostEditorScreenProps } from "./PostEditorScreen.types";

export default function PostEditorScreen({ postId }: PostEditorScreenProps) {
  return postId ? (
    <PrivateDraftBoundary key={postId} id={postId} kind="POST">
      <LegacyPostEditorScreen postId={postId} />
    </PrivateDraftBoundary>
  ) : (
    <LegacyPostEditorScreen />
  );
}

function LegacyPostEditorScreen({ postId }: PostEditorScreenProps) {
  const translate = useTranslations();

  const { isEdit, item, isLoading, notFound, error, saving, handleSubmit } =
    usePostEditor(postId);

  const title = isEdit
    ? translate("posts.editTitle")
    : translate("posts.createTitle");
  const subtitle = isEdit
    ? translate("posts.editDescription")
    : translate("posts.createDescription");
  const submitLabel = isEdit
    ? translate("general.actions.saveChanges")
    : translate("general.actions.create");

  if (error && !(error instanceof ApiRequestError && error.status === 404)) {
    return (
      <AdminPageLayout title={title} description={subtitle}>
        <Alert status="error" message={translate("posts.loadError")} />
      </AdminPageLayout>
    );
  }

  if (isEdit && isLoading) {
    return (
      <AdminPageLayout title={title} description={subtitle}>
        <div className="flex items-center gap-2" role="status">
          <span className="admin-spinner" aria-hidden="true" />
          <span>{translate("posts.loading")}</span>
        </div>
      </AdminPageLayout>
    );
  }

  if (isEdit && notFound) {
    return (
      <AdminPageLayout title={title} description={subtitle}>
        <div className="py-10 text-center text-(--text-muted)">
          {translate("posts.notFound")}
        </div>
      </AdminPageLayout>
    );
  }

  if (!item) {
    return null;
  }

  return (
    <PostForm
      key={postId ?? "new"}
      contentId={postId}
      initial={item}
      submitting={saving}
      submitLabel={submitLabel}
      onSubmitAction={handleSubmit}
      loadTagOptionsAction={loadTagOptionsAction}
      createTagAction={createTagAction}
      loadEntityTagsAction={loadEntityTagsAction}
      updateEntityTagsAction={updateEntityTagsAction}
      sidebarTitle={title}
      sidebarSubtitle={subtitle}
    />
  );
}
