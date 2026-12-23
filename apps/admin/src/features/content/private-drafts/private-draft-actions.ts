import { useState } from "react";

import { usePrivateSchedule } from "./private-draft-schedule";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { ConfirmationKey } from "./private-draft-confirmations";
import type { PrivateSchedule } from "./private-draft-schedule";
import type { PrivateDraftControls } from "./usePrivateDraft";

/**
 * Confirmation, busy and error state for the private draft's publication and history actions. Each
 * confirmed action runs once; the dialog closes when it completes.
 */
export function usePrivateDraftActions(draft: PrivateDraftControls) {
  const [confirmation, setConfirmation] = useState<ConfirmationKey | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminMessageKey | "">("");
  const [restoreVersion, setRestoreVersion] = useState("");
  const [legacyRevisionId, setLegacyRevisionId] = useState("");
  const schedule = usePrivateSchedule(
    draft.release?.state === "PENDING" ? draft.release.scheduledFor : null,
  );

  const requestSchedule = () => {
    if (schedule.validSchedule && schedule.scheduledTime > Date.now()) {
      setError("");
      setConfirmation("schedule");
    } else {
      schedule.setScheduleIsFuture(false);
    }
  };

  const confirm = () =>
    confirmSelection(
      { draft, confirmation, schedule, restoreVersion, legacyRevisionId },
      { setBusy, setError, setConfirmation },
    );

  return {
    confirmation,
    setConfirmation,
    busy,
    error,
    restoreVersion,
    setRestoreVersion,
    legacyRevisionId,
    setLegacyRevisionId,
    schedule,
    requestSchedule,
    confirm,
  };
}

export type PrivateDraftActions = ReturnType<typeof usePrivateDraftActions>;

type ConfirmRequest = {
  draft: PrivateDraftControls;
  confirmation: ConfirmationKey | null;
  schedule: Pick<
    PrivateSchedule,
    "scheduledFor" | "validSchedule" | "scheduledTime" | "setScheduleIsFuture"
  >;
  restoreVersion: string;
  legacyRevisionId: string;
};

type ConfirmUi = {
  setBusy: (busy: boolean) => void;
  setError: (error: AdminMessageKey | "") => void;
  setConfirmation: (confirmation: ConfirmationKey | null) => void;
};

/** Runs the confirmed action and settles the dialog: closed on success, showing a message on failure. */
function confirmSelection(request: ConfirmRequest, ui: ConfirmUi) {
  const { confirmation } = request;

  ui.setBusy(true);
  ui.setError("");

  const failed = () => {
    ui.setError(
      isPublicationConfirmation(confirmation)
        ? "drafts.publicationUncertain"
        : "drafts.recoveryFailed",
    );
    ui.setBusy(false);
  };

  try {
    settle(runConfirmation(request, ui), {
      done: (completed) => {
        if (completed) {
          ui.setConfirmation(null);
        }

        ui.setBusy(false);
      },
      failed,
    });
  } catch {
    failed();
  }
}

function isPublicationConfirmation(confirmation: ConfirmationKey | null) {
  return (
    confirmation !== null &&
    ["publish", "unpublish", "schedule", "cancelSchedule"].includes(
      confirmation,
    )
  );
}

/** Finishes a confirmed action: synchronous outcomes settle at once, pending ones when they resolve. */
function settle(
  outcome: boolean | Promise<boolean>,
  handlers: { done: (completed: boolean) => void; failed: () => void },
) {
  if (typeof outcome === "boolean") {
    handlers.done(outcome);

    return;
  }

  outcome.then(handlers.done, handlers.failed);
}

/**
 * Runs the confirmed action. Local discards finish synchronously; the rest return a promise. A boolean
 * false means the action was refused before it started (a schedule that is no longer in the future),
 * so the dialog stays open with the explanation.
 */
function runConfirmation(
  {
    draft,
    confirmation,
    schedule,
    restoreVersion,
    legacyRevisionId,
  }: ConfirmRequest,
  ui: ConfirmUi,
): boolean | Promise<boolean> {
  if (confirmation === "publish") {
    return draft.publication("PUBLISH").then(() => true);
  }

  if (confirmation === "unpublish") {
    return draft.publication("UNPUBLISH").then(() => true);
  }

  if (confirmation === "schedule") {
    const { scheduledFor, validSchedule, scheduledTime } = schedule;

    if (!scheduledFor || !validSchedule || scheduledTime <= Date.now()) {
      schedule.setScheduleIsFuture(false);
      ui.setError("drafts.futureScheduleRequired");

      return false;
    }

    return draft.publication("SCHEDULE", scheduledFor).then(() => true);
  }

  if (confirmation === "cancelSchedule") {
    return draft.publication("CANCEL_SCHEDULE").then(() => true);
  }

  if (confirmation === "local") {
    draft.discardLocal();

    return true;
  }

  if (confirmation === "reset") {
    return draft.reset().then(() => true);
  }

  if (confirmation === "restore") {
    return draft.restore(Number(restoreVersion)).then(() => true);
  }

  if (confirmation === "legacy") {
    return draft.restoreLegacy(legacyRevisionId).then(() => true);
  }

  return draft.reload().then(() => true);
}
