import { pageLayouts } from "@nextpress/shared/content";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { HomepageEditor } from "@/features/homepage/HomepageEditor/HomepageEditor";
import { PageForm } from "@/features/pages/PageForm";
import { PostForm } from "@/features/posts/PostForm";
import {
  createTagAction,
  loadCategoryOptionsAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { useTranslations } from "@/lib/i18n/use-translations";

import { privatePageValues, privatePostValues } from "./private-draft.client";
import { usePrivateDraftAdmission } from "./PrivateDraftBoundary.admission";

import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";

import type { PageFormValues } from "@/features/content/editor/contracts";
import type { PageFormProps } from "@/features/pages/PageForm/PageForm.types";

import type { Admission, DraftKind } from "./PrivateDraftBoundary.admission";

type PrivateAdmission = Extract<Admission, { phase: "private" }>;

const tagActions = {
  createTagAction,
  loadCategoryOptionsAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
};

/** A rejected or uncertain private session never falls back to direct record saving. */
export function PrivateDraftBoundary({
  id,
  kind,
  homepageEditor = false,
  children,
}: {
  id: string;
  kind: DraftKind;
  homepageEditor?: boolean;
  children: ReactNode;
}) {
  const translate = useTranslations();
  const { admission, reloadDraft } = usePrivateDraftAdmission(id, kind);

  if (admission.phase === "direct") {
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
      homepageEditor={homepageEditor}
      admission={admission}
      reloadDraft={reloadDraft}
    />
  );
}

function PrivateDraftForm({
  id,
  kind,
  homepageEditor,
  admission,
  reloadDraft,
}: {
  id: string;
  kind: DraftKind;
  homepageEditor: boolean;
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

  if (kind === "PAGE") {
    return (
      <PrivatePageForm
        id={id}
        generation={generation}
        homepageEditor={homepageEditor}
        draftValues={privatePageValues(draft)}
        editing={editing}
      />
    );
  }

  return (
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
  homepagePublication?: HomepagePublicationNotice | null,
) => Promise<void>;

/** A Homepage draft opens the Homepage editor; any other route to it forwards there, as direct editing does. */
function PrivatePageForm({
  id,
  generation,
  homepageEditor,
  draftValues,
  editing,
}: {
  id: string;
  generation: number;
  homepageEditor: boolean;
  draftValues: PageFormValues;
  editing: PageFormProps["privateEditing"];
}) {
  const translate = useTranslations();

  if (draftValues.type !== pageLayouts.home) {
    return (
      <PageForm
        contentId={id}
        key={generation}
        initial={draftValues}
        privateEditing={editing}
        onSubmitAction={() => false}
        submitLabel={translate("drafts.save")}
        sidebarTitle={translate("drafts.editPage")}
        {...tagActions}
      />
    );
  }

  if (!homepageEditor) {
    return <ForwardToHomepage />;
  }

  return (
    <HomepageEditor
      contentId={id}
      key={generation}
      initial={draftValues}
      privateEditing={editing}
      onSubmitAction={() => false}
      submitLabel={translate("drafts.save")}
    />
  );
}

function ForwardToHomepage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/homepage");
  }, [router]);

  return null;
}
