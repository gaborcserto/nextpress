"use client";

import { pageLayouts } from "@nextpress/shared/content";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import {
  EditorStatus,
  editorStatusOf,
} from "@/features/content/editor/EditorStatus";
import { PrivateDraftBoundary } from "@/features/content/private-drafts/PrivateDraftBoundary";
import { HomepageEditor } from "@/features/homepage/HomepageEditor/HomepageEditor";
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

export default function PageEditorScreen({
  id,
  homepageEditor,
}: PageEditorScreenProps) {
  return id ? (
    <PrivateDraftBoundary
      key={id}
      id={id}
      kind="PAGE"
      homepageEditor={homepageEditor}
    >
      <PageEditorContent id={id} homepageEditor={homepageEditor} />
    </PrivateDraftBoundary>
  ) : (
    <PageEditorContent />
  );
}

function PageEditorContent({
  id,
  homepageEditor = false,
}: PageEditorScreenProps) {
  const translate = useTranslations();

  const { isEdit, item, isLoading, notFound, error, saving, handleSubmit } =
    usePageEditor(id);
  const router = useRouter();
  // The Homepage is edited on its own route; the Pages route forwards to it, so there is one editor.
  const forwardToHomepage = !homepageEditor && item?.type === pageLayouts.home;

  useEffect(() => {
    if (forwardToHomepage) {
      router.replace("/admin/homepage");
    }
  }, [forwardToHomepage, router]);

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

  if (!item || forwardToHomepage) {
    return null;
  }

  if (homepageEditor) {
    return (
      <HomepageEditor
        key={id}
        contentId={id}
        initial={item}
        submitting={saving}
        submitLabel={submitLabel}
        onSubmitAction={handleSubmit}
      />
    );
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
