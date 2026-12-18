"use client";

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
  saving: boolean;
  revisionsHref?: string;
  privateDraft: PrivateDraftControls | null;
  preview: ReactNode;
  onCancelAction: () => void;
};

function privateSaveStatus(
  draft: PrivateDraftControls,
  translate: (key: AdminMessageKey, values?: { version: number }) => string,
) {
  switch (draft.phase) {
    case "saving":
      return translate("drafts.saving");
    case "unsaved":
      return translate("drafts.unsaved");
    case "saved":
      return draft.version
        ? translate("drafts.savedVersion", { version: draft.version })
        : translate("drafts.noSavedVersion");
    default:
      return draft.message ? translate(draft.message) : "";
  }
}

export function EditorActions({
  publication,
  saveStatus,
  submitLabel,
  saving,
  revisionsHref,
  privateDraft,
  preview,
  onCancelAction,
}: EditorActionsProps) {
  const translate = useTranslations();

  const headerSlot = useContext(EditorHeaderContext);
  const actions = (
    <div className="admin-action-layout">
      <div className="admin-action-status">
        <Badge data-content-status={publication.status}>
          {translate(publicationLabels[savedPublicationState(publication)])}
        </Badge>
        <span role="status">
          {privateDraft
            ? privateSaveStatus(privateDraft, translate)
            : saveStatus}
        </span>
      </div>
      <div className="admin-action-controls">
        <div className="admin-editor-buttons">
          {revisionsHref && (
            <LinkButton variant="ghost" href={revisionsHref}>
              <FaClock aria-hidden="true" />
              <span className="min-w-0">{translate("revisions.working")}</span>
            </LinkButton>
          )}
          {preview}
          {privateDraft && (
            <a
              className="admin-button admin-button-ghost"
              href="#private-publication"
            >
              <FaCalendarAlt aria-hidden="true" />
              {translate("content.publication")}
            </a>
          )}
          <AdminButton variant="ghost" onClick={onCancelAction}>
            <FaTimes aria-hidden="true" />
            {translate("general.actions.cancel")}
          </AdminButton>
          <AdminAsyncButton
            type="submit"
            form="admin-content-editor"
            color="primary"
            className="admin-editor-submit"
            aria-label={saving ? translate("content.saving") : submitLabel}
            loading={saving}
            loadingLabel={translate("content.saving")}
            icon={FaSave}
          >
            {submitLabel}
          </AdminAsyncButton>
        </div>
      </div>
    </div>
  );

  if (headerSlot === undefined) {
    return actions;
  }

  return headerSlot ? createPortal(actions, headerSlot) : null;
}
