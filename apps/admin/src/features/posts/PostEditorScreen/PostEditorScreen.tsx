"use client";

import {
  EditorStatus,
  editorStatusOf,
} from "@/features/content/editor/EditorStatus";
import { PrivateDraftBoundary } from "@/features/content/private-drafts/PrivateDraftBoundary";
import {
  createTagAction,
  loadCategoryOptionsAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { useTranslations } from "@/lib/i18n/use-translations";

import { usePostEditor } from "./PostEditorScreen.hooks";
import { PostForm } from "../PostForm";

import type { PostEditorScreenProps } from "./PostEditorScreen.types";

export default function PostEditorScreen({ postId }: PostEditorScreenProps) {
  return postId ? (
    <PrivateDraftBoundary key={postId} id={postId} kind="POST">
      <PostEditorContent postId={postId} />
    </PrivateDraftBoundary>
  ) : (
    <PostEditorContent />
  );
}

function PostEditorContent({ postId }: PostEditorScreenProps) {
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

  const status = editorStatusOf({
    error,
    isEdit,
    isLoading,
    missing: notFound,
    messages: {
      error: translate("posts.loadError"),
      loading: translate("posts.loading"),
      notFound: translate("posts.notFound"),
    },
  });

  if (status) {
    return <EditorStatus {...status} title={title} subtitle={subtitle} />;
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
      loadCategoryOptionsAction={loadCategoryOptionsAction}
      createTagAction={createTagAction}
      loadEntityTagsAction={loadEntityTagsAction}
      updateEntityTagsAction={updateEntityTagsAction}
      sidebarTitle={title}
      sidebarSubtitle={subtitle}
    />
  );
}
