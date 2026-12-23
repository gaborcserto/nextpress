"use client";

import {
  EditorStatus,
  editorStatusOf,
} from "@/features/content/editor/EditorStatus";
import { PrivateDraftBoundary } from "@/features/content/private-drafts/PrivateDraftBoundary";
import {
  createTagAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { useTranslations } from "@/lib/i18n/use-translations";

import { usePageEditor } from "./PageEditorScreen.hooks";
import { PageForm } from "../PageForm";

import type { PageEditorScreenProps } from "./PageEditorScreen.types";

export default function PageEditorScreen({ id }: PageEditorScreenProps) {
  return id ? (
    <PrivateDraftBoundary key={id} id={id} kind="PAGE">
      <LegacyPageEditorScreen id={id} />
    </PrivateDraftBoundary>
  ) : (
    <LegacyPageEditorScreen />
  );
}

function LegacyPageEditorScreen({ id }: PageEditorScreenProps) {
  const translate = useTranslations();

  const { isEdit, item, isLoading, notFound, error, saving, handleSubmit } =
    usePageEditor(id);

  const title = isEdit
    ? translate("pages.editTitle")
    : translate("pages.createTitle");
  const subtitle = isEdit
    ? translate("pages.editDescription")
    : translate("pages.createDescription");

  const submitLabel = translate(
    isEdit ? "general.actions.save" : "general.actions.create",
  );

  const status = editorStatusOf({
    error,
    isEdit,
    isLoading,
    missing: notFound || !item,
    messages: {
      error: translate("pages.loadError"),
      loading: translate("pages.loading"),
      notFound: translate("pages.notFound"),
    },
  });

  if (status) {
    return <EditorStatus {...status} title={title} subtitle={subtitle} />;
  }

  if (!item) {
    return null;
  }

  return (
    <PageForm
      key={id ?? "new"}
      contentId={id}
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
