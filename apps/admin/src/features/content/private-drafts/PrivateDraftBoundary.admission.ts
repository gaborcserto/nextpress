import { useEffect, useState } from "react";

import {
  PrivateDraftRequestError,
  requestPrivateDraft,
  requestPrivateDraftAdmission,
} from "./private-draft.client";

import type { WorkingAggregateEnvelope } from "@nextpress/shared/working-aggregate";

export type Admission =
  | { phase: "checking" }
  | { phase: "direct" }
  | { phase: "error" }
  | {
      phase: "private";
      draft: WorkingAggregateEnvelope;
      generation: number;
      acceptedVersion?: number;
    };

export type DraftKind = "PAGE" | "POST";

/** Checks private editing once per editor mount and reloads the draft when the editor asks. */
export function usePrivateDraftAdmission(id: string, kind: DraftKind) {
  const [admission, setAdmission] = useState<Admission>({ phase: "checking" });

  useEffect(() => {
    let active = true;

    requestPrivateDraftAdmission(id)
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
              ? { phase: "direct" }
              : { phase: "error" },
          );
        }
      });

    return () => {
      active = false;
    };
  }, [id, kind]);

  async function reloadDraft(
    canApply: () => boolean,
    acceptedVersion?: number,
  ) {
    const draft = await requestPrivateDraft(id);

    if (draft.aggregate.kind !== kind || !canApply()) {
      throw new Error("Reload could not safely replace the current editor");
    }

    setAdmission({
      phase: "private",
      draft,
      generation: admission.phase === "private" ? admission.generation + 1 : 0,
      acceptedVersion,
    });
  }

  return { admission, reloadDraft };
}
