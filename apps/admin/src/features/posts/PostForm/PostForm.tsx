"use client";

import { EditorialLabelSchema } from "@nextpress/shared/editorial-label";
import { slugify } from "@nextpress/shared/slugify";
import { useState } from "react";
import { Node, type Descendant } from "slate";

import {
  buildInitialForm,
  getEntityId,
  normalizeSlateValue,
} from "@/features/content/editor/editor";
import { EditorActions } from "@/features/content/editor/EditorActions";
import { useEditorSubmission } from "@/features/content/editor/useEditorSubmission";
import { EditorDetails } from "@/features/content/EditorDetails";
import LivePreview from "@/features/content/LivePreview/LivePreview";
import {
  PrivateDraftRecovery,
  PrivateDraftStatus,
} from "@/features/content/private-drafts/PrivateDraftStatus";
import PublicationDatePicker from "@/features/content/PublicationDatePicker/PublicationDatePicker";
import { SlugField } from "@/features/content/SlugField";
import { DocumentImageField } from "@/features/media/editor-fields/DocumentImageField";
import { CoverMediaField } from "@/features/media/editor-fields/EditorMediaFields";
import { TagsField } from "@/features/taxonomy/TagsField";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EMPTY_SLATE_VALUE, SlateEditor } from "@/ui/components";
import { Field, FormGrid12, Input, Section, Select } from "@/ui/primitives";
import { AdminPageColumns, AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { postWorkingPatch } from "../post.client";
import { PostIntroFields } from "../PostIntroFields";

import type {
  PostFormProps,
  PostFormValues,
  PostStatus,
} from "./PostForm.types";

/** Link previews usually cut a summary off after about 160 characters. */
const SUMMARY_HINT_THRESHOLD = 300;

function plainTextLength(nodes: Descendant[]) {
  return nodes.map((node) => Node.string(node)).join("").length;
}

export default function PostForm({
  privateEditing,
  contentId,
  initial,
  onSubmitAction,
  submitting = false,
  submitLabel: providedSubmitLabel,
  loadTagOptionsAction,
  createTagAction,
  sidebarTitle,
}: PostFormProps) {
  const translate = useTranslations();
  const statusOptions: readonly { value: PostStatus; label: string }[] = [
    { value: "DRAFT", label: translate("content.publicationState.draft") },
    {
      value: "PUBLISHED",
      label: translate("content.publicationState.published"),
    },
  ];
  const submitLabel = providedSubmitLabel ?? translate("posts.save");

  // Generate a missing slug from an existing title.
  const [form, setForm] = useState<PostFormValues>(() => {
    const built = buildInitialForm(initial);

    return {
      ...built,
      excerpt: normalizeSlateValue(initial.excerpt),
      editorialLabel: initial.editorialLabel ?? null,
      content: normalizeSlateValue(initial.content),
    } as PostFormValues;
  });

  // An existing custom slug remains independent of the title.
  const [slugEdited, setSlugEdited] = useState<boolean>(() => {
    if (!initial.title || !initial.slug) {
      return false;
    }

    const autoSlug = slugify(initial.title);

    return initial.slug !== autoSlug;
  });
  /** Named setter for specific field */
  const setField = <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  /** Auto-update slug unless user manually edited it */
  const onTitleChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugEdited ? prev.slug : slugify(value),
    }));
  };

  function onSlugChange(value: string) {
    setSlugEdited(true);
    setField("slug", slugify(value));
    clearFieldError("slug");
  }

  function matchTitleSlug() {
    setSlugEdited(false);
    setField("slug", slugify(form.title));
    clearFieldError("slug");
  }

  const {
    privateDraft,
    unsaved,
    handleSubmit,
    fieldErrors,
    clearFieldError,
    saveStatus,
    savedPublication,
  } = useEditorSubmission({
    form,
    setForm,
    submitting,
    privateEditing,
    formPatch: postWorkingPatch,
    onSubmitAction,
  });
  const entityId = contentId ?? getEntityId(initial);
  const summaryLength = plainTextLength(form.excerpt ?? EMPTY_SLATE_VALUE);

  if (privateDraft?.recovering) {
    return (
      <AdminPageLayout
        title={sidebarTitle ?? translate("dashboard.post")}
        workspace="editor"
      >
        <PrivateDraftRecovery draft={privateDraft} />
      </AdminPageLayout>
    );
  }

  return (
    <form id="admin-content-editor" onSubmit={handleSubmit}>
      {unsaved.dialog}
      <AdminPageLayout
        title={sidebarTitle ?? translate("dashboard.post")}
        workspace="editor"
      >
        <LivePreview
          kind="posts"
          id={entityId}
          savedContent={initial}
          privateSnapshot={privateDraft?.savedPreview}
          values={form}
          renderHeader={(preview) => (
            <EditorActions
              publication={
                privateDraft?.publicState ?? savedPublication ?? initial
              }
              saveStatus={saveStatus}
              submitLabel={submitLabel}
              saving={
                privateDraft ? privateDraft.phase === "saving" : submitting
              }
              revisionsHref={
                entityId && !privateEditing
                  ? `/admin/posts/${entityId}/revisions`
                  : undefined
              }
              privateDraft={privateDraft}
              preview={preview}
              onCancelAction={() =>
                unsaved.requestNavigation(() => history.back())
              }
            />
          )}
        >
          <fieldset inert={submitting && !privateEditing} className="contents">
            <AdminPageColumns
              main={
                <>
                  <Section title={translate("content.details")} titleHidden>
                    <Field
                      label={translate("general.fields.title")}
                      htmlFor="post-title"
                    >
                      <Input
                        id="post-title"
                        className="admin-title-input"
                        size="lg"
                        fullWidth
                        value={form.title}
                        onChange={(e) => {
                          onTitleChange(e.target.value);
                          clearFieldError("title");

                          if (!slugEdited) {
                            clearFieldError("slug");
                          }
                        }}
                        required
                        error={fieldErrors.title}
                      />
                    </Field>
                    <SlugField
                      id="post-slug"
                      label={translate("content.url")}
                      prefix="/posts/"
                      value={form.slug}
                      error={fieldErrors.slug}
                      customized={slugEdited}
                      onChangeAction={onSlugChange}
                      onMatchTitleAction={matchTitleSlug}
                    />
                  </Section>
                  <Section title={translate("editorialLabel.title")}>
                    <Field
                      label={translate("editorialLabel.title")}
                      htmlFor="post-editorial-label"
                      hint={translate("editorialLabel.hint")}
                      span={12}
                    >
                      <Select
                        id="post-editorial-label"
                        disabled={!!privateEditing}
                        fullWidth
                        value={form.editorialLabel ?? ""}
                        options={[
                          {
                            value: "",
                            label: translate("editorialLabel.none"),
                          },
                          {
                            value: "EXCLUSIVE",
                            label: translate("editorialLabel.exclusive"),
                          },
                          {
                            value: "OPINION",
                            label: translate("editorialLabel.opinion"),
                          },
                          {
                            value: "ANALYSIS",
                            label: translate("editorialLabel.analysis"),
                          },
                          {
                            value: "LIVE",
                            label: translate("editorialLabel.live"),
                          },
                        ]}
                        onChangeAction={(value) => {
                          const parsed = EditorialLabelSchema.safeParse(value);

                          setField(
                            "editorialLabel",
                            parsed.success ? parsed.data : null,
                          );
                        }}
                      />
                    </Field>
                  </Section>
                  <Section
                    title={translate("posts.summary")}
                    bodyPadding="none"
                  >
                    <PostIntroFields
                      key={privateDraft?.contentKey ?? 0}
                      excerpt={form.excerpt ?? EMPTY_SLATE_VALUE}
                      onExcerptChangeAction={(value) =>
                        setField("excerpt", value)
                      }
                    />
                    {summaryLength > SUMMARY_HINT_THRESHOLD && (
                      <p
                        role="status"
                        className="px-4 pb-4 text-sm text-(--status-warning-text)"
                      >
                        {translate("posts.summaryLengthHint", {
                          count: summaryLength,
                        })}
                      </p>
                    )}
                  </Section>
                  <Section title={translate("content.body")} bodyPadding="none">
                    {!privateEditing && form.pageDocument !== undefined ? (
                      <DocumentImageField
                        value={form.pageDocument}
                        onChange={(document) =>
                          setField("pageDocument", document)
                        }
                        renderEditor={(actions) => (
                          <SlateEditor
                            key={privateDraft?.contentKey ?? 0}
                            embedded
                            assetActions={actions}
                            value={form.content ?? EMPTY_SLATE_VALUE}
                            onChangeAction={(val) => setField("content", val)}
                          />
                        )}
                      />
                    ) : (
                      <SlateEditor
                        key={privateDraft?.contentKey ?? 0}
                        embedded
                        value={form.content ?? EMPTY_SLATE_VALUE}
                        onChangeAction={(val) => setField("content", val)}
                      />
                    )}
                  </Section>
                </>
              }
              aside={
                <>
                  {privateDraft && <PrivateDraftStatus draft={privateDraft} />}
                  <Section
                    title={
                      privateEditing
                        ? translate("content.publicDetails")
                        : translate("content.publishing")
                    }
                  >
                    <FormGrid12>
                      <Field
                        label={translate("general.status")}
                        htmlFor="post-status"
                        span={12}
                      >
                        <Select
                          id="post-status"
                          disabled={!!privateEditing}
                          fullWidth
                          value={form.status}
                          options={statusOptions}
                          onChangeAction={(value) =>
                            setField("status", value as PostStatus)
                          }
                        />
                      </Field>

                      <Field
                        label={translate("publicationDate.date")}
                        htmlFor="post-published-at-datetime"
                        span={12}
                      >
                        <PublicationDatePicker
                          id="post-published-at"
                          disabled={!!privateEditing}
                          value={form.publishedAt ?? null}
                          onChange={(value) => setField("publishedAt", value)}
                        />
                      </Field>
                    </FormGrid12>
                    <p className="mt-4 text-sm text-(--text-muted)">
                      {translate("content.author")} ·{" "}
                      {initial.authorName ?? translate("content.unassigned")}
                    </p>
                  </Section>
                  <Section title={translate("media.cover")}>
                    <CoverMediaField
                      value={form.cover}
                      onChange={(media) => setField("cover", media)}
                      readOnly={Boolean(privateEditing)}
                    />
                  </Section>
                  <Section title={translate("taxonomy.tags")} titleHidden>
                    <TagsField
                      value={form.tags}
                      onChangeAction={(tags) => setField("tags", tags)}
                      loadOptionsAction={loadTagOptionsAction}
                      createTagAction={createTagAction}
                      persist={false}
                    />
                  </Section>
                  <EditorDetails
                    id={entityId}
                    createdAt={initial.createdAt}
                    updatedAt={initial.updatedAt}
                  />
                </>
              }
            />
          </fieldset>
        </LivePreview>
      </AdminPageLayout>
    </form>
  );
}
