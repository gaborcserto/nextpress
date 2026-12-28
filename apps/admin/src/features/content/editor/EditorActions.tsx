import { useContext } from "react";
import { createPortal } from "react-dom";
import { FaCalendarAlt, FaClock, FaSave, FaTimes } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Badge } from "@/ui/primitives/Badge";
import {
  AdminAsyncButton,
  AdminButton,
  LinkButton,
} from "@/ui/primitives/Buttons";
import { EditorHeaderContext } from "@/ui/shell/EditorHeaderContext";

import {
  publicationLabels,
  savedPublicationState,
} from "../publication/publication-status";

import type { ReactNode } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { PrivateDraftControls } from "../private-drafts/usePrivateDraft";
import type { PublicationFields } from "../publication/publication-status";

type EditorActionsProps = {
  publication: PublicationFields;
  saveStatus: string;
  submitLabel: string;
  /** Save of an existing record is disabled until it differs from the saved version; Create is never gated. */
  saveDisabled: boolean;
  saving: boolean;
  revisionsHref?: string;
  privateDraft: PrivateDraftControls | null;
  preview: ReactNode;
  onCancelAction: () => void;
};

type Translate = (key: AdminMessageKey, values?: { version: number }) => string;

function privateSaveStatus(draft: PrivateDraftControls, translate: Translate) {
  switch (draft.phase) {
    case "saving":
      return translate("drafts.saving");
    case "unsaved":
      return translate("drafts.unsaved");
    case "saved":
      if (draft.homepageNotice) {
        return translate(draft.homepageNotice);
      }

      return draft.version
        ? translate("drafts.savedVersion", { version: draft.version })
        : translate("drafts.noSavedVersion");
    default:
      return draft.message ? translate(draft.message) : "";
  }
}

/** Editor header actions. Rendered in the shell header slot when one is mounted, inline otherwise. */
export function EditorActions(props: EditorActionsProps) {
  const headerSlot = useContext(EditorHeaderContext);
  const actions = <EditorActionsLayout {...props} />;

  if (headerSlot === undefined) {
    return actions;
  }

  return headerSlot ? createPortal(actions, headerSlot) : null;
}

function EditorActionsLayout({
  publication,
  saveStatus,
  submitLabel,
  saveDisabled,
  saving,
  revisionsHref,
  privateDraft,
  preview,
  onCancelAction,
}: EditorActionsProps) {
  return (
    <div className="admin-action-layout">
      <EditorStatus
        publication={publication}
        saveStatus={saveStatus}
        privateDraft={privateDraft}
      />
      <div className="admin-action-controls">
        <div className="admin-editor-buttons">
          <EditorLinks
            revisionsHref={revisionsHref}
            preview={preview}
            hasPrivateDraft={privateDraft !== null}
          />
          <AdminButton variant="ghost" onClick={onCancelAction}>
            <CancelLabel />
          </AdminButton>
          <SubmitButton
            saving={saving}
            submitLabel={submitLabel}
            disabled={saveDisabled}
          />
        </div>
      </div>
    </div>
  );
}

function EditorStatus({
  publication,
  saveStatus,
  privateDraft,
}: {
  publication: PublicationFields;
  saveStatus: string;
  privateDraft: PrivateDraftControls | null;
}) {
  const translate = useTranslations();

  return (
    <div className="admin-action-status">
      <Badge data-content-status={publication.status}>
        {translate(publicationLabels[savedPublicationState(publication)])}
      </Badge>
      <span role="status">
        {privateDraft ? privateSaveStatus(privateDraft, translate) : saveStatus}
      </span>
    </div>
  );
}

function EditorLinks({
  revisionsHref,
  preview,
  hasPrivateDraft,
}: {
  revisionsHref?: string;
  preview: ReactNode;
  hasPrivateDraft: boolean;
}) {
  const translate = useTranslations();

  return (
    <>
      {revisionsHref && (
        <LinkButton variant="ghost" href={revisionsHref}>
          <FaClock aria-hidden="true" />
          <span className="min-w-0">{translate("revisions.working")}</span>
        </LinkButton>
      )}
      {preview}
      {hasPrivateDraft && (
        <a
          className="admin-button admin-button-ghost"
          href="#private-publication"
        >
          <FaCalendarAlt aria-hidden="true" />
          {translate("content.publication")}
        </a>
      )}
    </>
  );
}

function CancelLabel() {
  const translate = useTranslations();

  return (
    <>
      <FaTimes aria-hidden="true" />
      {translate("general.actions.cancel")}
    </>
  );
}

function SubmitButton({
  saving,
  submitLabel,
  disabled,
}: {
  saving: boolean;
  submitLabel: string;
  disabled: boolean;
}) {
  const translate = useTranslations();

  return (
    <AdminAsyncButton
      type="submit"
      form="admin-content-editor"
      color="primary"
      className="admin-editor-submit"
      aria-label={saving ? translate("content.saving") : submitLabel}
      loading={saving}
      disabled={disabled}
      loadingLabel={translate("content.saving")}
      icon={FaSave}
    >
      {submitLabel}
    </AdminAsyncButton>
  );
}
