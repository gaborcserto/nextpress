import { pageLayouts } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { FaLock } from "react-icons/fa";

import { EditorBodyField } from "@/features/content/editor/EditorBodyField";
import { EditorPublishingFields } from "@/features/content/editor/EditorPublishingFields";
import { EditorDetails } from "@/features/content/EditorDetails";
import { PrivateDraftStatus } from "@/features/content/private-drafts/PrivateDraftStatus";
import { SlugField } from "@/features/content/SlugField";
import { HomepageCompositionFields } from "@/features/homepage/HomepageCompositionFields/HomepageCompositionFields";
import { HomepageSidebarFields } from "@/features/homepage/HomepageCompositionFields/HomepageSidebarFields";
import {
  CoverMediaField,
  GalleryMediaField,
} from "@/features/media/editor-fields/EditorMediaFields";
import { TagMultiSelect } from "@/features/taxonomy/TagMultiSelect";
import { TagsField } from "@/features/taxonomy/TagsField";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Field, Input, Section } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";

import { EventFields } from "../EventFields";
import { ListingFields } from "../ListingFields";
import { PageTypeField } from "../PageTypeField";
import { RedirectField } from "../RedirectField";
import styles from "./PageForm.module.css";

import type { PageFormValues } from "@/features/content/editor/contracts";

import type { PageFormProps } from "./PageForm.types";
import type { usePageForm } from "./use-page-form";
import type { usePageHomepage } from "./use-page-homepage";

type PageState = ReturnType<typeof usePageForm>;
type Homepage = ReturnType<typeof usePageHomepage>;

/** Title, URL and type. A system page keeps its type and URL fixed; the Home page's URL is its site root. */
function PageDetailsSection({
  state,
  protectedType,
  protectedSlug,
  isHomePage,
  contentId,
}: {
  state: PageState;
  protectedType: boolean;
  protectedSlug: boolean;
  isHomePage: boolean;
  contentId: PageFormProps["contentId"];
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("content.details")} titleHidden>
      <PageTitleField state={state} protectedType={protectedType} />
      <PageUrlTypeFields
        state={state}
        protectedType={protectedType}
        protectedSlug={protectedSlug}
        isHomePage={isHomePage}
        contentId={contentId}
      />
    </Section>
  );
}

function PageTitleField({
  state,
  protectedType,
}: {
  state: PageState;
  protectedType: boolean;
}) {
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
        {protectedType && <Badge>{translate("pages.systemPage")}</Badge>}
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
  protectedType,
  protectedSlug,
  isHomePage,
  contentId,
}: {
  state: PageState;
  protectedType: boolean;
  protectedSlug: boolean;
  isHomePage: boolean;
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
        readOnly={protectedSlug || isHomePage}
        lockedReason={
          protectedSlug
            ? translate("pages.fixedForSystem")
            : isHomePage
              ? translate("pages.homeUrlFixed")
              : undefined
        }
        onChangeAction={titleSlug.onSlugChange}
        onMatchTitleAction={titleSlug.matchTitleSlug}
      />
      <Field label={translate("pages.type")} htmlFor="page-type">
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

/** The body is titled as the introduction on the Home page. */
function PageBodySection({
  state,
  isHomePage,
  contentKey,
  privateEditing,
}: {
  state: Pick<PageState, "form" | "setField">;
  isHomePage: boolean;
  contentKey: number;
  privateEditing: boolean;
}) {
  const translate = useTranslations();
  const { form, setField } = state;

  return (
    <Section
      title={
        isHomePage
          ? translate("homepage.introduction")
          : translate("content.body")
      }
      bodyPadding="none"
    >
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

/** Publishing panel: status and date, shared with the Post editor. */
function PagePublishingFields({
  state,
  privateEditing,
  authorName,
}: {
  state: Pick<PageState, "form" | "setField">;
  privateEditing: boolean;
  authorName: string | null | undefined;
}) {
  const translate = useTranslations();
  const { form, setField } = state;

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
      statusOptions={[
        { value: "DRAFT", label: translate("content.publicationState.draft") },
        {
          value: "PUBLISHED",
          label: translate("content.publicationState.published"),
        },
      ]}
      onStatusChangeAction={(value) =>
        setField("status", value as PageFormValues["status"])
      }
      publishedAt={form.publishedAt}
      onPublishedAtChangeAction={(value) => setField("publishedAt", value)}
      authorName={authorName}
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

/** Cover and tags are not shown for the Home page; its sidebar edits the composition instead. */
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

function PageHomepageComposition({
  state,
  homepage,
  privateEditing,
  variant,
}: {
  state: Pick<PageState, "form" | "setField">;
  homepage: Pick<Homepage, "sources" | "website">;
  privateEditing: boolean;
  variant: "main" | "sidebar";
}) {
  const { form, setField } = state;
  const value = form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS;

  const onChangeAction = (next: typeof value) =>
    setField("homepageComposition", next);

  return variant === "main" ? (
    <HomepageCompositionFields
      value={value}
      sources={homepage.sources}
      website={homepage.website}
      disabled={privateEditing}
      onChangeAction={onChangeAction}
    />
  ) : (
    <HomepageSidebarFields
      value={value}
      sources={homepage.sources}
      website={homepage.website}
      disabled={privateEditing}
      onChangeAction={onChangeAction}
    />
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

/** Main column: details, composition (Home only), gallery, body and the type-specific sections. */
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
      <PageDetailsSection
        state={state}
        protectedType={state.protectedType}
        protectedSlug={state.protectedSlug}
        isHomePage={state.isHomePage}
        contentId={contentId}
      />
      {state.isHomePage && (
        <PageHomepageComposition
          state={state}
          homepage={state.homepage}
          privateEditing={privateEditing}
          variant="main"
        />
      )}
      {state.form.type === pageLayouts.gallery && (
        <PageGallerySection state={state} privateEditing={privateEditing} />
      )}
      <PageBodySection
        state={state}
        isHomePage={state.isHomePage}
        contentKey={state.submission.privateDraft?.contentKey ?? 0}
        privateEditing={privateEditing}
      />
      <PageTypeSections state={state} />
    </>
  );
}

/** Home page: its composition sidebar. Other pages: cover and tags. */
function PageSidebarSpecifics({
  state,
  homepage,
  isHomePage,
  privateEditing,
  loadTagOptionsAction,
  createTagAction,
}: {
  state: PageState;
  homepage: Homepage;
  isHomePage: boolean;
  privateEditing: boolean;
  loadTagOptionsAction: PageFormProps["loadTagOptionsAction"];
  createTagAction: PageFormProps["createTagAction"];
}) {
  if (isHomePage) {
    return (
      <PageHomepageComposition
        state={state}
        homepage={homepage}
        privateEditing={privateEditing}
        variant="sidebar"
      />
    );
  }

  return (
    <PageMediaTagSections
      state={state}
      privateEditing={privateEditing}
      loadTagOptionsAction={loadTagOptionsAction}
      createTagAction={createTagAction}
    />
  );
}

/** Aside: listing tag, draft status, publishing, the sidebar specifics and details. */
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
      <PageSidebarSpecifics
        state={state}
        homepage={state.homepage}
        isHomePage={state.isHomePage}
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
