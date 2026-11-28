"use client";

import { useEffect, useState } from "react";

import { PageForm } from "@/features/pages/PageForm";
import { PostForm } from "@/features/posts/PostForm";
import {
  createTagAction,
  loadEntityTagsAction,
  loadTagOptionsAction,
  updateEntityTagsAction,
} from "@/features/taxonomy/tag.client";
import { useTranslations } from "@/lib/i18n/use-translations";

import {
  privatePageValues,
  privatePostValues,
  PrivateDraftRequestError,
  requestPrivateDraft,
} from "./private-draft.client";

import type { WorkingAggregateEnvelope } from "@nextpress/shared/working-aggregate";
import type { ReactNode } from "react";

type Admission =
  | { phase: "checking" }
  | { phase: "legacy" }
  | { phase: "error" }
  | {
      phase: "private";
      draft: WorkingAggregateEnvelope;
      generation: number;
      acceptedVersion?: number;
    };

/** A rejected or uncertain private session never falls back to a legacy live-save handler. */
export function PrivateDraftBoundary({
  id,
  kind,
  children,
}: {
  id: string;
  kind: "PAGE" | "POST";
  children: ReactNode;
}) {
  const translate = useTranslations();

  const [admission, setAdmission] = useState<Admission>({ phase: "checking" });

  useEffect(() => {
    let active = true;

    requestPrivateDraft(id)
      .then((draft) => {
        if (active) {
          setAdmission(
            draft.aggregate.kind === kind
              ? { phase: "private", draft, generation: 0 }
              : { phase: "error" },
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setAdmission(
            error instanceof PrivateDraftRequestError &&
              error.status === 503 &&
              error.code === "PRIVATE_DRAFT_DISABLED"
              ? { phase: "legacy" }
              : { phase: "error" },
          );
        }
      });

    return () => {
      active = false;
    };
  }, [id, kind]);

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

  const editing = {
    draft: admission.draft,
    offerRecovery:
      admission.draft.version > 0 &&
      admission.draft.pendingPrivateChanges === true &&
      admission.acceptedVersion !== admission.draft.version,
    reloadAction: async (canApply: () => boolean, acceptedVersion?: number) => {
      const draft = await requestPrivateDraft(id);

      if (draft.aggregate.kind !== kind || !canApply()) {
        throw new Error("Reload could not safely replace the current editor");
      }

      setAdmission({
        phase: "private",
        draft,
        generation: admission.generation + 1,
        acceptedVersion,
      });
    },
  };
  const tagActions = {
    createTagAction,
    loadEntityTagsAction,
    loadTagOptionsAction,
    updateEntityTagsAction,
  };

  return kind === "PAGE" ? (
    <PageForm
      contentId={id}
      key={admission.generation}
      initial={privatePageValues(admission.draft)}
      privateEditing={editing}
      onSubmitAction={() => false}
      submitLabel={translate("drafts.save")}
      sidebarTitle={translate("drafts.editPage")}
      {...tagActions}
    />
  ) : (
    <PostForm
      key={admission.generation}
      initial={privatePostValues(admission.draft)}
      privateEditing={editing}
      onSubmitAction={() => false}
      submitLabel={translate("drafts.save")}
      sidebarTitle={translate("drafts.editPost")}
      {...tagActions}
    />
  );
}
