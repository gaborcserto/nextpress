"use client";

import { pageLayouts } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { slugify } from "@nextpress/shared/slugify";
import { useState } from "react";
import { FaLock } from "react-icons/fa";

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
import { HomepageCompositionFields } from "@/features/homepage/HomepageCompositionFields/HomepageCompositionFields";
import { HomepageSidebarFields } from "@/features/homepage/HomepageCompositionFields/HomepageSidebarFields";
import { useDraftHomepage } from "@/features/homepage/useDraftHomepage";
import { useHomepageSources } from "@/features/homepage/useHomepageSources";
import { useWebsiteTemplate } from "@/features/homepage/useWebsiteTemplate";
import { DocumentImageField } from "@/features/media/editor-fields/DocumentImageField";
import {
  CoverMediaField,
  GalleryMediaField,
} from "@/features/media/editor-fields/EditorMediaFields";
import { TagMultiSelect } from "@/features/taxonomy/TagMultiSelect";
import { TagsField } from "@/features/taxonomy/TagsField";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EMPTY_SLATE_VALUE, SlateEditor } from "@/ui/components";
import { Field, FormGrid12, Input, Select, Section } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";
import { AdminPageColumns, AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { EventFields } from "../EventFields";
import { ListingFields } from "../ListingFields";
import { pageWorkingPatch } from "../page.client";
import { PageTypeField } from "../PageTypeField";
import { RedirectField } from "../RedirectField";
import styles from "./PageForm.module.css";

import type { PageFormValues } from "@/features/content/editor/contracts";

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
  const submitLabel = providedSubmitLabel ?? translate("general.actions.save");
  const statusOptions = [
    { value: "DRAFT", label: translate("content.publicationState.draft") },
    {
      value: "PUBLISHED",
      label: translate("content.publicationState.published"),
    },
  ] as const;

  // init state
  const [form, setForm] = useState<PageFormValues>(() => {
    const built = buildInitialForm(initial) as PageFormValues;

    return {
      ...built,
      content: normalizeSlateValue(built.content),
    };
  });

  const [slugEdited, setSlugEdited] = useState<boolean>(Boolean(initial.slug));

  const setField = <K extends keyof PageFormValues>(
    key: K,
    value: PageFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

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

  const handleListingChange = (
    key: "listingKind" | "listingTaxonomyId",
    value: PageFormValues["listingKind"] | PageFormValues["listingTaxonomyId"],
  ) => {
    if (key === "listingKind") {
      setField("listingKind", value as PageFormValues["listingKind"]);
    } else {
      setField(
        "listingTaxonomyId",
        value as PageFormValues["listingTaxonomyId"],
      );
    }
  };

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
    formPatch: pageWorkingPatch,
    onSubmitAction,
  });
  const entityId = contentId ?? getEntityId(initial);
  const protectedType =
    Boolean(entityId) &&
    (initial.type === pageLayouts.home ||
      (initial.type === pageLayouts.posts && initial.slug === "posts"));
  const protectedSlug =
    Boolean(entityId) &&
    initial.type === pageLayouts.posts &&
    initial.slug === "posts";
  // The Home page is served at the site root, so its URL is not editable and its cover and tags are not shown.
  const isHomePage = form.type === pageLayouts.home;
  const homepageDraft = useDraftHomepage(
    isHomePage ? (form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS) : null,
  );
  const website = useWebsiteTemplate(isHomePage);
  const homepageSources = useHomepageSources(
    form.homepageReferences ?? { posts: [], categories: [] },
  );

  if (privateDraft?.recovering) {
    return (
      <AdminPageLayout
        title={sidebarTitle ?? translate("pages.page")}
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
        title={sidebarTitle ?? translate("pages.page")}
        workspace="editor"
      >
        <LivePreview
          kind="pages"
          id={entityId}
          savedContent={initial}
          privateSnapshot={privateDraft?.savedPreview}
          homepageDraft={homepageDraft}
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
                  ? `/admin/pages/${entityId}/revisions`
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
                    <div className={styles.titleField}>
                      <div className={styles.titleLabelRow}>
                        <label htmlFor="page-title" className="label">
                          <span className="label-text text-sm">
                            {translate("general.fields.title")}
                          </span>
                        </label>
                        {protectedType && (
                          <Badge>{translate("pages.systemPage")}</Badge>
                        )}
                      </div>
                      <Input
                        id="page-title"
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
                    </div>
                    <div className={styles.urlAndType}>
                      <SlugField
                        id="page-slug"
                        label={translate("content.url")}
                        prefix="/"
                        value={form.slug}
                        error={fieldErrors.slug}
                        customized={slugEdited}
                        readOnly={protectedSlug || isHomePage}
                        lockedReason={
                          protectedSlug
                            ? translate("pages.fixedForSystem")
                            : isHomePage
                              ? translate("pages.homeUrlFixed")
                              : undefined
                        }
                        onChangeAction={onSlugChange}
                        onMatchTitleAction={matchTitleSlug}
                      />
                      <Field
                        label={translate("pages.type")}
                        htmlFor="page-type"
                      >
                        <PageTypeField
                          id="page-type"
                          disabled={protectedType}
                          value={form.type}
                          pageId={contentId}
                          onChange={(v) => setField("type", v)}
                        />
                        {protectedType && (
                          <p className={styles.lockedNote}>
                            <FaLock size={11} aria-hidden="true" />
                            {translate("pages.setBySystem")}
                          </p>
                        )}
                      </Field>
                    </div>
                  </Section>

                  {isHomePage && (
                    <HomepageCompositionFields
                      value={
                        form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS
                      }
                      sources={homepageSources}
                      website={website}
                      disabled={!!privateEditing}
                      onChangeAction={(next) =>
                        setField("homepageComposition", next)
                      }
                    />
                  )}

                  {form.type === pageLayouts.gallery && (
                    <Section title={translate("media.gallery")}>
                      <GalleryMediaField
                        value={form.gallery ?? []}
                        onChange={(media) => setField("gallery", media)}
                        readOnly={Boolean(privateEditing)}
                      />
                    </Section>
                  )}

                  <Section
                    title={
                      isHomePage
                        ? translate("homepage.introduction")
                        : translate("content.body")
                    }
                    bodyPadding="none"
                  >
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
                          onChangeAction={(value) =>
                            setField("redirectTo", value)
                          }
                        />
                      </fieldset>
                    </Section>
                  )}
                </>
              }
              aside={
                <>
                  {form.type === pageLayouts.posts && (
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
                  )}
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
                        htmlFor="page-status"
                        span={12}
                      >
                        <Select
                          id="page-status"
                          disabled={!!privateEditing}
                          fullWidth
                          value={form.status}
                          options={statusOptions}
                          onChangeAction={(value) =>
                            setField(
                              "status",
                              value as PageFormValues["status"],
                            )
                          }
                        />
                      </Field>

                      <Field
                        label={translate("publicationDate.date")}
                        htmlFor="page-published-at-datetime"
                        span={12}
                      >
                        <PublicationDatePicker
                          id="page-published-at"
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
                  {isHomePage && (
                    <HomepageSidebarFields
                      value={
                        form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS
                      }
                      sources={homepageSources}
                      website={website}
                      disabled={!!privateEditing}
                      onChangeAction={(next) =>
                        setField("homepageComposition", next)
                      }
                    />
                  )}
                  {!isHomePage && (
                    <>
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
                    </>
                  )}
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
