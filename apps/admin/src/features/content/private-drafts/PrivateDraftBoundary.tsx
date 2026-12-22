"use client";

import { PageForm } from "@/features/pages/PageForm";
import { PostForm } from "@/features/posts/PostForm";
import {
  createTagAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { useTranslations } from "@/lib/i18n/use-translations";

import { privatePageValues, privatePostValues } from "./private-draft.client";
import { usePrivateDraftAdmission } from "./PrivateDraftBoundary.admission";

import type { ReactNode } from "react";

import type { Admission, DraftKind } from "./PrivateDraftBoundary.admission";

type PrivateAdmission = Extract<Admission, { phase: "private" }>;

const tagActions = {
  createTagAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
};

/** A rejected or uncertain private session never falls back to a legacy live-save handler. */
export function PrivateDraftBoundary({
  id,
  kind,
  children,
}: {
  id: string;
  kind: DraftKind;
  children: ReactNode;
}) {
  const translate = useTranslations();
  const { admission, reloadDraft } = usePrivateDraftAdmission(id, kind);

  if (admission.phase === "legacy") {
    return children;
  }

  if (admission.phase !== "private") {
    return (
      <p role="status">
        {admission.phase === "checking"
          ? translate("drafts.checkingAdmission")
          : translate("drafts.loadFailed")}
      </p>
    );
  }

  return (
    <PrivateDraftForm
      id={id}
      kind={kind}
      admission={admission}
      reloadDraft={reloadDraft}
    />
  );
}

function PrivateDraftForm({
  id,
  kind,
  admission,
  reloadDraft,
}: {
  id: string;
  kind: DraftKind;
  admission: PrivateAdmission;
  reloadDraft: PrivateEditingReload;
}) {
  const translate = useTranslations();
  const { draft, generation, acceptedVersion } = admission;
  const editing = {
    draft,
    offerRecovery:
      draft.version > 0 &&
      draft.pendingPrivateChanges === true &&
      acceptedVersion !== draft.version,
    reloadAction: reloadDraft,
  };

  return kind === "PAGE" ? (
    <PageForm
      contentId={id}
      key={generation}
      initial={privatePageValues(draft)}
      privateEditing={editing}
      onSubmitAction={() => false}
      submitLabel={translate("drafts.save")}
      sidebarTitle={translate("drafts.editPage")}
      {...tagActions}
    />
  ) : (
    <PostForm
      key={generation}
      initial={privatePostValues(draft)}
      privateEditing={editing}
      onSubmitAction={() => false}
      submitLabel={translate("drafts.save")}
      sidebarTitle={translate("drafts.editPost")}
      {...tagActions}
    />
  );
}

type PrivateEditingReload = (
  canApply: () => boolean,
  acceptedVersion?: number,
) => Promise<void>;
