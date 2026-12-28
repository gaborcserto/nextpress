import {
  DEFAULT_HOMEPAGE_SETTINGS,
  type HomepageSettings,
} from "@nextpress/shared/homepage-settings";

import { EditorScaffold } from "@/features/content/editor/EditorScaffold";
import { EditorDetails } from "@/features/content/EditorDetails";
import { PrivateDraftStatus } from "@/features/content/private-drafts/PrivateDraftStatus";
import {
  PagePublishingFields,
  PageTitleField,
} from "@/features/pages/PageForm/PageFormSections";
import { usePageForm } from "@/features/pages/PageForm/use-page-form";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Section } from "@/ui/primitives";

import { HomepageBaseCard } from "../HomepageBaseCard/HomepageBaseCard";
import { HomepageCompositionFields } from "../HomepageCompositionFields/HomepageCompositionFields";
import { useHomepageEditorData } from "../useHomepageEditorData";
import { HomepageSearchDescription } from "./HomepageSearchDescription";

import type { PageFormProps } from "@/features/pages/PageForm/PageForm.types";

export type HomepageEditorProps = Pick<
  PageFormProps,
  | "contentId"
  | "initial"
  | "onSubmitAction"
  | "submitting"
  | "submitLabel"
  | "privateEditing"
>;

/**
 * The dedicated Homepage editor. The primary column holds the document details, the base content and one
 * card per optional section in its configured order; the secondary column holds the private draft,
 * publication and document metadata, as the Page editor does. The Homepage has no body, URL or other page fields: its title, its
 * publication and its composition are all it edits. Saving, publishing, revisions and Live Preview
 * use the same save pipeline as the other page editors.
 */
export function HomepageEditor({
  contentId,
  initial,
  onSubmitAction,
  submitting = false,
  submitLabel,
  privateEditing,
}: HomepageEditorProps) {
  const translate = useTranslations();
  const state = usePageForm({
    initial,
    contentId,
    privateEditing,
    submitting,
    onSubmitAction,
  });
  const { homepageDraft, website, sources, references } = useHomepageEditorData(
    state.form,
  );
  const editing = Boolean(privateEditing);
  const composition =
    state.form.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS;

  const onCompositionChange = (next: HomepageSettings) =>
    state.setField("homepageComposition", next);
  const privateDraft = state.submission.privateDraft;

  return (
    <EditorScaffold
      kind="pages"
      contentType="homepage"
      revisionsHref="/admin/homepage/revisions"
      title={translate("general.navigation.homepage")}
      entityId={state.entityId}
      initial={initial}
      values={state.form}
      homepageDraft={homepageDraft}
      submission={state.submission}
      privateEditing={editing}
      submitting={submitting}
      submitLabel={submitLabel ?? translate("general.actions.save")}
      main={
        <>
          <Section title={translate("content.details")}>
            <PageTitleField state={state} />
            <HomepageSearchDescription
              value={state.form.excerpt ?? []}
              onChangeAction={(next) => state.setField("excerpt", next)}
            />
          </Section>
          <HomepageBaseCard
            value={composition}
            basePage={references.basePage}
            patch={(update) =>
              onCompositionChange({ ...composition, ...update })
            }
          />
          <HomepageCompositionFields
            value={composition}
            sources={sources}
            website={website}
            onChangeAction={onCompositionChange}
          />
        </>
      }
      aside={
        <>
          {privateDraft && <PrivateDraftStatus draft={privateDraft} />}
          <PagePublishingFields
            state={state}
            privateEditing={editing}
            authorName={state.initial.authorName}
            publishedOnly
          />
          <EditorDetails
            id={state.entityId}
            createdAt={state.initial.createdAt}
            updatedAt={state.initial.updatedAt}
          />
        </>
      }
    />
  );
}
