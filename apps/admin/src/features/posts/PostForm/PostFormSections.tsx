import { EditorialLabelSchema } from "@nextpress/shared/editorial-label";
import { Node, type Descendant } from "slate";

import { EditorBodyField } from "@/features/content/editor/EditorBodyField";
import { EditorPublishingFields } from "@/features/content/editor/EditorPublishingFields";
import { EditorDetails } from "@/features/content/EditorDetails";
import { PrivateDraftStatus } from "@/features/content/private-drafts/PrivateDraftStatus";
import { SlugField } from "@/features/content/SlugField";
import { CoverMediaField } from "@/features/media/editor-fields/EditorMediaFields";
import { TagsField } from "@/features/taxonomy/TagsField";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EMPTY_SLATE_VALUE } from "@/ui/components";
import { Field, Input, Section, Select } from "@/ui/primitives";

import { PostIntroFields } from "../PostIntroFields";

import type { EditorPrivateDraft } from "@/features/content/editor/EditorScaffold";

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

type TitleSlugHandlers = {
  slugEdited: boolean;
  onTitleChange: (value: string) => void;
  onSlugChange: (value: string) => void;
  matchTitleSlug: () => void;
};

function PostTitleSlugSection({
  form,
  fieldErrors,
  clearFieldError,
  titleSlug,
}: {
  form: PostFormValues;
  fieldErrors: Partial<Record<"title" | "slug", string>>;
  clearFieldError: (key: "title" | "slug") => void;
  titleSlug: TitleSlugHandlers;
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("content.details")} titleHidden>
      <Field label={translate("general.fields.title")} htmlFor="post-title">
        <Input
          id="post-title"
          className="admin-title-input"
          size="lg"
          fullWidth
          value={form.title}
          onChange={(e) => {
            titleSlug.onTitleChange(e.target.value);
            clearFieldError("title");

            if (!titleSlug.slugEdited) {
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
        customized={titleSlug.slugEdited}
        onChangeAction={titleSlug.onSlugChange}
        onMatchTitleAction={titleSlug.matchTitleSlug}
      />
    </Section>
  );
}

function PostEditorialLabelSection({
  form,
  privateEditing,
  onChangeAction,
}: {
  form: PostFormValues;
  privateEditing: boolean;
  onChangeAction: (label: PostFormValues["editorialLabel"]) => void;
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("editorialLabel.title")}>
      <Field
        label={translate("editorialLabel.title")}
        htmlFor="post-editorial-label"
        hint={translate("editorialLabel.hint")}
        span={12}
      >
        <Select
          id="post-editorial-label"
          disabled={privateEditing}
          fullWidth
          value={form.editorialLabel ?? ""}
          options={[
            { value: "", label: translate("editorialLabel.none") },
            {
              value: "EXCLUSIVE",
              label: translate("editorialLabel.exclusive"),
            },
            { value: "OPINION", label: translate("editorialLabel.opinion") },
            { value: "ANALYSIS", label: translate("editorialLabel.analysis") },
            { value: "LIVE", label: translate("editorialLabel.live") },
          ]}
          onChangeAction={(value) => {
            const parsed = EditorialLabelSchema.safeParse(value);

            onChangeAction(parsed.success ? parsed.data : null);
          }}
        />
      </Field>
    </Section>
  );
}

function PostSummarySection({
  form,
  contentKey,
  onExcerptChangeAction,
}: {
  form: PostFormValues;
  contentKey: number;
  onExcerptChangeAction: (value: Descendant[]) => void;
}) {
  const translate = useTranslations();
  const excerpt = form.excerpt ?? EMPTY_SLATE_VALUE;
  const summaryLength = plainTextLength(excerpt);

  return (
    <Section title={translate("posts.summary")} bodyPadding="none">
      <PostIntroFields
        key={contentKey}
        excerpt={excerpt}
        onExcerptChangeAction={onExcerptChangeAction}
      />
      {summaryLength > SUMMARY_HINT_THRESHOLD && (
        <p
          role="status"
          className="px-4 pb-4 text-sm text-(--status-warning-text)"
        >
          {translate("posts.summaryLengthHint", { count: summaryLength })}
        </p>
      )}
    </Section>
  );
}

function PostBodySection({
  form,
  contentKey,
  privateEditing,
  setField,
}: {
  form: PostFormValues;
  contentKey: number;
  privateEditing: boolean;
  setField: <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => void;
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("content.body")} bodyPadding="none">
      <EditorBodyField
        content={form.content}
        pageDocument={form.pageDocument}
        contentKey={contentKey}
        privateEditing={privateEditing}
        onContentChangeAction={(value) => setField("content", value)}
        onPageDocumentChangeAction={(value) => setField("pageDocument", value)}
      />
    </Section>
  );
}

export function PostAsideFields({
  form,
  setField,
  initial,
  entityId,
  privateEditing,
  privateDraft,
  loadTagOptionsAction,
  loadCategoryOptionsAction,
  createTagAction,
}: {
  form: PostFormValues;
  setField: <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => void;
  initial: PostFormProps["initial"];
  entityId: string | undefined;
  privateEditing: boolean;
  privateDraft: EditorPrivateDraft;
  loadTagOptionsAction: Parameters<typeof TagsField>[0]["loadOptionsAction"];
  loadCategoryOptionsAction: Parameters<
    typeof TagsField
  >[0]["loadOptionsAction"];
  createTagAction: Parameters<typeof TagsField>[0]["createTagAction"];
}) {
  const translate = useTranslations();

  return (
    <>
      {privateDraft && <PrivateDraftStatus draft={privateDraft} />}
      <PostPublishingFields
        form={form}
        setField={setField}
        privateEditing={privateEditing}
        authorName={initial.authorName}
      />
      <Section title={translate("media.cover")}>
        <CoverMediaField
          value={form.cover}
          onChange={(media) => setField("cover", media)}
          readOnly={privateEditing}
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
      <Section title={translate("taxonomy.categories")} titleHidden>
        <TagsField
          label={translate("taxonomy.categories")}
          placeholder={translate("taxonomy.addCategory")}
          removeLabelKey="taxonomy.removeCategoryNamed"
          value={form.categories}
          onChangeAction={(categories) => setField("categories", categories)}
          loadOptionsAction={loadCategoryOptionsAction}
          persist={false}
        />
      </Section>
      <EditorDetails
        id={entityId}
        createdAt={initial.createdAt}
        updatedAt={initial.updatedAt}
      />
    </>
  );
}

/** Publishing panel: status and date, plus the title that changes while a private draft is open. */
function PostPublishingFields({
  form,
  setField,
  privateEditing,
  authorName,
}: {
  form: PostFormValues;
  setField: <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => void;
  privateEditing: boolean;
  authorName: string | null | undefined;
}) {
  const translate = useTranslations();

  return (
    <EditorPublishingFields
      idPrefix="post"
      disabled={privateEditing}
      title={
        privateEditing
          ? translate("content.publicDetails")
          : translate("content.publishing")
      }
      status={form.status}
      statusOptions={[
        { value: "DRAFT", label: translate("content.publicationState.draft") },
        {
          value: "PUBLISHED",
          label: translate("content.publicationState.published"),
        },
      ]}
      onStatusChangeAction={(value) => setField("status", value as PostStatus)}
      publishedAt={form.publishedAt}
      onPublishedAtChangeAction={(value) => setField("publishedAt", value)}
      authorName={authorName}
    />
  );
}

/** The main column: title and link, editorial label, summary and body. */
export function PostMainFields({
  form,
  setField,
  submission,
  titleSlug,
  privateEditing,
  contentKey,
}: {
  form: PostFormValues;
  setField: <K extends keyof PostFormValues>(
    key: K,
    value: PostFormValues[K],
  ) => void;
  submission: {
    fieldErrors: Partial<Record<"title" | "slug", string>>;
    clearFieldError: (key: "title" | "slug") => void;
  };
  titleSlug: TitleSlugHandlers;
  privateEditing: boolean;
  contentKey: number;
}) {
  return (
    <>
      <PostTitleSlugSection
        form={form}
        fieldErrors={submission.fieldErrors}
        clearFieldError={submission.clearFieldError}
        titleSlug={titleSlug}
      />
      <PostEditorialLabelSection
        form={form}
        privateEditing={privateEditing}
        onChangeAction={(label) => setField("editorialLabel", label)}
      />
      <PostSummarySection
        form={form}
        contentKey={contentKey}
        onExcerptChangeAction={(value) => setField("excerpt", value)}
      />
      <PostBodySection
        form={form}
        contentKey={contentKey}
        privateEditing={privateEditing}
        setField={setField}
      />
    </>
  );
}
