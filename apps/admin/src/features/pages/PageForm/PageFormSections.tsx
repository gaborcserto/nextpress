import { pageLayouts } from "@nextpress/shared/content";

import { EditorBodyField } from "@/features/content/editor/EditorBodyField";
import { EditorPublishingFields } from "@/features/content/editor/EditorPublishingFields";
import { EditorDetails } from "@/features/content/EditorDetails";
import { PrivateDraftStatus } from "@/features/content/private-drafts/PrivateDraftStatus";
import { SlugField } from "@/features/content/SlugField";
import {
  CoverMediaField,
  GalleryMediaField,
} from "@/features/media/editor-fields/EditorMediaFields";
import { TagMultiSelect } from "@/features/taxonomy/TagMultiSelect";
import { TagsField } from "@/features/taxonomy/TagsField";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Field, Input, Section } from "@/ui/primitives";

import { EventFields } from "../EventFields";
import { ListingFields } from "../ListingFields";
import { PageTypeField } from "../PageTypeField";
import { RedirectField } from "../RedirectField";
import styles from "./PageForm.module.css";

import type { PageFormValues } from "@/features/content/editor/contracts";

import type { PageFormProps } from "./PageForm.types";
import type { usePageForm } from "./use-page-form";

type PageState = ReturnType<typeof usePageForm>;

/** Title, URL and type of an ordinary page. */
function PageDetailsSection({
  state,
  contentId,
}: {
  state: PageState;
  contentId: PageFormProps["contentId"];
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("content.details")} titleHidden>
      <PageTitleField state={state} />
      <PageUrlTypeFields state={state} contentId={contentId} />
    </Section>
  );
}

/** The page title. The Homepage editor reuses it; its URL and type are fixed there. */
export function PageTitleField({ state }: { state: PageState }) {
  const translate = useTranslations();
  const { form, submission, titleSlug } = state;
  const { fieldErrors, clearFieldError } = submission;

  return (
    <div className={styles.titleField}>
      <div className={styles.titleLabelRow}>
        <label htmlFor="page-title" className="label">
          <span className="label-text text-sm">
            {translate("general.fields.title")}
          </span>
        </label>
      </div>
      <Input
        id="page-title"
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
    </div>
  );
}

function PageUrlTypeFields({
  state,
  contentId,
}: {
  state: PageState;
  contentId: PageFormProps["contentId"];
}) {
  const translate = useTranslations();
  const { form, setField, submission, titleSlug } = state;

  return (
    <div className={styles.urlAndType}>
      <SlugField
        id="page-slug"
        label={translate("content.url")}
        prefix="/"
        value={form.slug}
        error={submission.fieldErrors.slug}
        customized={titleSlug.slugEdited}
        onChangeAction={titleSlug.onSlugChange}
        onMatchTitleAction={titleSlug.matchTitleSlug}
      />
      <Field label={translate("pages.type")} htmlFor="page-type">
        <PageTypeField
          id="page-type"
          value={form.type}
          pageId={contentId}
          onChange={(v) => setField("type", v)}
        />
      </Field>
    </div>
  );
}

/** Type-specific sections. Listing, event and redirect are shown read-only until they are editable here. */
function PageTypeSections({
  state,
}: {
  state: Pick<PageState, "form" | "setField" | "handleListingChange">;
}) {
  const translate = useTranslations();
  const { form, setField, handleListingChange } = state;

  return (
    <>
      {form.type === "LISTING" && (
        <Section
          title={translate("pages.listingConfiguration")}
          desc={translate("pages.listingUnavailable")}
        >
          <fieldset disabled>
            <ListingFields
              listingKind={form.listingKind}
              listingTaxonomyId={form.listingTaxonomyId}
              onChangeAction={handleListingChange}
            />
          </fieldset>
        </Section>
      )}

      {form.type === "EVENT_PAGE" && (
        <Section
          title={translate("pages.eventDetails")}
          desc={translate("pages.eventUnavailable")}
        >
          <fieldset disabled>
            <EventFields
              values={form}
              onChangeAction={(key, value) => setField(key, value)}
            />
          </fieldset>
        </Section>
      )}

      {form.type === "REDIRECT" && (
        <Section
          title={translate("pages.redirect")}
          desc={translate("pages.redirectUnavailable")}
        >
          <fieldset disabled>
            <RedirectField
              value={form.redirectTo}
              onChangeAction={(value) => setField("redirectTo", value)}
            />
          </fieldset>
        </Section>
      )}
    </>
  );
}

function PageBodySection({
  state,
  contentKey,
  privateEditing,
}: {
  state: Pick<PageState, "form" | "setField">;
  contentKey: number;
  privateEditing: boolean;
}) {
  const translate = useTranslations();
  const { form, setField } = state;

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

/**
 * Publishing panel: status and date, shared with the Homepage editor. The Homepage passes
 * `publishedOnly`, because it stays published: it can be edited, but never moved to draft.
 */
export function PagePublishingFields({
  state,
  privateEditing,
  authorName,
  publishedOnly = false,
}: {
  state: Pick<PageState, "form" | "setField">;
  privateEditing: boolean;
  authorName: string | null | undefined;
  publishedOnly?: boolean;
}) {
  const translate = useTranslations();
  const { form, setField } = state;
  const publishedOption = {
    value: "PUBLISHED",
    label: translate("content.publicationState.published"),
  };
  const statusOptions = publishedOnly
    ? [publishedOption]
    : [
        {
          value: "DRAFT",
          label: translate("content.publicationState.draft"),
        },
        publishedOption,
      ];

  return (
    <EditorPublishingFields
      idPrefix="page"
      disabled={privateEditing}
      title={
        privateEditing
          ? translate("content.publicDetails")
          : translate("content.publishing")
      }
      status={form.status}
      statusOptions={statusOptions}
      onStatusChangeAction={(value) =>
        setField("status", value as PageFormValues["status"])
      }
      publishedAt={form.publishedAt}
      onPublishedAtChangeAction={(value) => setField("publishedAt", value)}
      authorName={authorName}
      showAuthor={!publishedOnly}
    />
  );
}

/** The posts-listing page selects which tag its listing filters by. */
function PageListingTagSection({
  state,
  loadTagOptionsAction,
}: {
  state: Pick<PageState, "form" | "setForm">;
  loadTagOptionsAction: PageFormProps["loadTagOptionsAction"];
}) {
  const translate = useTranslations();
  const { form, setForm } = state;

  if (form.type !== pageLayouts.posts) {
    return null;
  }

  return (
    <Section
      title={translate("pages.postsListing")}
      desc={translate("pages.filterHint")}
    >
      <TagMultiSelect
        className="min-w-0"
        label={translate("pages.filterByTag")}
        placeholder={translate("taxonomy.searchTags")}
        value={
          form.listingTaxonomyId
            ? [
                form.listingTag ?? {
                  id: form.listingTaxonomyId,
                  name: form.listingTaxonomyId,
                  slug: form.listingTaxonomyId,
                },
              ]
            : []
        }
        onChangeAction={(tags) => {
          const listingTag = tags.at(-1) ?? null;
          setForm((current) => ({
            ...current,
            listingTag,
            listingTaxonomyId: listingTag?.id ?? null,
          }));
        }}
        loadOptionsAction={loadTagOptionsAction}
      />
    </Section>
  );
}

/** Cover and tags of an ordinary page. */
function PageMediaTagSections({
  state,
  privateEditing,
  loadTagOptionsAction,
  createTagAction,
}: {
  state: Pick<PageState, "form" | "setField">;
  privateEditing: boolean;
  loadTagOptionsAction: PageFormProps["loadTagOptionsAction"];
  createTagAction: PageFormProps["createTagAction"];
}) {
  const translate = useTranslations();
  const { form, setField } = state;

  return (
    <>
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
    </>
  );
}

/** Gallery pages edit their images in the main column. */
function PageGallerySection({
  state,
  privateEditing,
}: {
  state: Pick<PageState, "form" | "setField">;
  privateEditing: boolean;
}) {
  const translate = useTranslations();
  const { form, setField } = state;

  return (
    <Section title={translate("media.gallery")}>
      <GalleryMediaField
        value={form.gallery ?? []}
        onChange={(media) => setField("gallery", media)}
        readOnly={privateEditing}
      />
    </Section>
  );
}

/** Main column: details, gallery, body and the type-specific sections. */
export function PageMainFields({
  state,
  privateEditing,
  contentId,
}: {
  state: PageState;
  privateEditing: boolean;
  contentId: PageFormProps["contentId"];
}) {
  return (
    <>
      <PageDetailsSection state={state} contentId={contentId} />
      {state.form.type === pageLayouts.gallery && (
        <PageGallerySection state={state} privateEditing={privateEditing} />
      )}
      <PageBodySection
        state={state}
        contentKey={state.submission.privateDraft?.contentKey ?? 0}
        privateEditing={privateEditing}
      />
      <PageTypeSections state={state} />
    </>
  );
}

/** Aside: listing tag, draft status, publishing, cover and tags, and details. */
export function PageAsideFields({
  state,
  privateEditing,
  loadTagOptionsAction,
  createTagAction,
}: {
  state: PageState;
  privateEditing: boolean;
  loadTagOptionsAction: PageFormProps["loadTagOptionsAction"];
  createTagAction: PageFormProps["createTagAction"];
}) {
  const privateDraft = state.submission.privateDraft;

  return (
    <>
      <PageListingTagSection
        state={state}
        loadTagOptionsAction={loadTagOptionsAction}
      />
      {privateDraft && <PrivateDraftStatus draft={privateDraft} />}
      <PagePublishingFields
        state={state}
        privateEditing={privateEditing}
        authorName={state.initial.authorName}
      />
      <PageMediaTagSections
        state={state}
        privateEditing={privateEditing}
        loadTagOptionsAction={loadTagOptionsAction}
        createTagAction={createTagAction}
      />
      <EditorDetails
        id={state.entityId}
        createdAt={state.initial.createdAt}
        updatedAt={state.initial.updatedAt}
      />
    </>
  );
}
