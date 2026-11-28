"use client";

import { useEffect, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminTimestamp,
  useAdminTimestampFormatter,
} from "@/lib/settings/admin-date-time";
import { AdminButton } from "@/ui/primitives/Buttons";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";
import { Select } from "@/ui/primitives/Select";

import PublicationDatePicker from "../PublicationDatePicker/PublicationDatePicker";

import type { PrivateDraftControls } from "./usePrivateDraft";

const recoveryConfirmation = {
  publish: {
    title: "drafts.confirmPublish",
    description: "drafts.confirmPublishDetail",
  },
  unpublish: {
    title: "drafts.confirmUnpublish",
    description: "drafts.confirmUnpublishDetail",
  },
  schedule: {
    title: "drafts.confirmSchedule",
    description: "drafts.confirmScheduleDetail",
  },
  cancelSchedule: {
    title: "drafts.confirmCancelSchedule",
    description: "drafts.confirmCancelScheduleDetail",
  },
  local: {
    title: "drafts.confirmDiscardLocal",
    description: "drafts.confirmDiscardLocalDetail",
  },
  reset: {
    title: "drafts.confirmReset",
    description: "drafts.confirmResetDetail",
  },
  reload: {
    title: "drafts.confirmReload",
    description: "drafts.confirmReloadDetail",
  },
  restore: {
    title: "drafts.confirmRestore",
    description: "drafts.confirmRestoreDetail",
  },
  legacy: {
    title: "drafts.confirmLegacy",
    description: "drafts.confirmLegacyDetail",
  },
} as const;

export function PrivateDraftRecovery({
  draft,
}: {
  draft: PrivateDraftControls;
}) {
  const translate = useTranslations();

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function discard() {
    setBusy(true);
    setError("");

    try {
      await draft.reset();
      setConfirmDiscard(false);
    } catch {
      setError(translate("drafts.discardFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="admin-private-draft"
      aria-label={translate("drafts.recover")}
    >
      <h2 className="font-semibold">{translate("drafts.recover")}</h2>
      <p>{translate("drafts.recoveryDiffers", { version: draft.version })}</p>
      <p>
        {draft.savedAt ? (
          <>
            {translate("drafts.saved")} <AdminTimestamp value={draft.savedAt} />
          </>
        ) : (
          translate("drafts.saveTimeUnavailable")
        )}
      </p>
      <p role="status">{draft.message ? translate(draft.message) : null}</p>
      <div className="flex flex-wrap gap-2 mt-2">
        <AdminButton type="button" disabled={busy} onClick={draft.recover}>
          {translate("drafts.recover")}
        </AdminButton>
        <AdminButton
          type="button"
          disabled={busy || draft.pending}
          onClick={() => setConfirmDiscard(true)}
        >
          {translate("drafts.discardRecovery")}
        </AdminButton>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        title={translate("drafts.discardRecoveryTitle")}
        confirmLabel={translate("drafts.discardRecovery")}
        onCancelAction={() => setConfirmDiscard(false)}
        onConfirmAction={() => {
          void discard();
        }}
        loading={busy}
        error={error}
      >
        {translate(recoveryConfirmation.reset.description)}
      </ConfirmDialog>
    </section>
  );
}

export function PrivateDraftStatus({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();

  const [confirmation, setConfirmation] = useState<
    keyof typeof recoveryConfirmation | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [restoreVersion, setRestoreVersion] = useState("");
  const [legacyRevisionId, setLegacyRevisionId] = useState("");
  const [scheduledFor, setScheduledFor] = useState<string | null>(() =>
    draft.release?.state === "PENDING" ? draft.release.scheduledFor : null,
  );
  const formatTimestamp = useAdminTimestampFormatter();
  const [validSchedule, setValidSchedule] = useState(true);
  const scheduledTime = Date.parse(scheduledFor ?? "");
  const [scheduleIsFuture, setScheduleIsFuture] = useState(
    () => scheduledTime > Date.now(),
  );

  useEffect(() => {
    if (!scheduleIsFuture) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;

    function waitForExpiry() {
      const remaining = scheduledTime - Date.now();
      timer = setTimeout(
        () => {
          if (Date.now() < scheduledTime) {
            waitForExpiry();
          } else {
            setScheduleIsFuture(false);
          }
        },
        Math.max(0, Math.min(remaining, 2_147_483_647)),
      );
    }

    waitForExpiry();

    return () => clearTimeout(timer);
  }, [scheduledTime, scheduleIsFuture]);

  const changeSchedule = (value: string | null) => {
    setScheduledFor(value);
    setScheduleIsFuture(Date.parse(value ?? "") > Date.now());
  };

  const requestSchedule = () => {
    if (validSchedule && scheduledTime > Date.now()) {
      setError("");
      setConfirmation("schedule");
    } else {
      setScheduleIsFuture(false);
    }
  };
  const publicationDisabled =
    busy ||
    draft.pending ||
    draft.dirty ||
    draft.phase !== "saved" ||
    draft.version === 0;
  const releaseLabels = {
    PENDING: "drafts.release.pending",
    CANCELLED: "drafts.release.cancelled",
    EXECUTED: "drafts.release.executed",
  } as const;
  const dialog = recoveryConfirmation[confirmation ?? "reload"];

  const confirm = async () => {
    setBusy(true);
    setError("");

    try {
      if (confirmation === "publish") {
        await draft.publication("PUBLISH");
      } else if (confirmation === "unpublish") {
        await draft.publication("UNPUBLISH");
      } else if (confirmation === "schedule") {
        if (!scheduledFor || !validSchedule || scheduledTime <= Date.now()) {
          setScheduleIsFuture(false);
          setError(translate("drafts.futureScheduleRequired"));

          return;
        }

        await draft.publication("SCHEDULE", scheduledFor);
      } else if (confirmation === "cancelSchedule") {
        await draft.publication("CANCEL_SCHEDULE");
      } else if (confirmation === "local") {
        draft.discardLocal();
      } else if (confirmation === "reset") {
        await draft.reset();
      } else if (confirmation === "restore") {
        await draft.restore(Number(restoreVersion));
      } else if (confirmation === "legacy") {
        await draft.restoreLegacy(legacyRevisionId);
      } else {
        await draft.reload();
      }

      setConfirmation(null);
    } catch {
      setError(
        confirmation &&
          ["publish", "unpublish", "schedule", "cancelSchedule"].includes(
            confirmation,
          )
          ? translate("drafts.publicationUncertain")
          : translate("drafts.recoveryFailed"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="admin-private-draft"
      id="private-publication"
      aria-label={translate("drafts.title")}
    >
      <h2 className="font-semibold">{translate("drafts.title")}</h2>
      <p>{translate("drafts.publishHint")}</p>
      <p>
        {draft.pendingPrivateChanges
          ? translate("drafts.pendingChanges")
          : translate("drafts.matchesSource")}
      </p>
      <p id="private-release-summary">
        {translate("drafts.scheduledRelease")}{" "}
        {draft.release ? (
          <>
            <AdminTimestamp value={draft.release.scheduledFor} /> (
            {translate(releaseLabels[draft.release.state])})
          </>
        ) : (
          translate("drafts.noneScheduled")
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <AdminButton
          type="button"
          disabled={publicationDisabled}
          onClick={() => setConfirmation("publish")}
        >
          {draft.publicState.status === "PUBLISHED"
            ? translate("drafts.publishChanges")
            : translate("drafts.publish")}
        </AdminButton>
        <AdminButton
          type="button"
          disabled={
            publicationDisabled || draft.publicState.status !== "PUBLISHED"
          }
          onClick={() => setConfirmation("unpublish")}
        >
          {translate("drafts.unpublish")}
        </AdminButton>
      </div>
      <details
        className="admin-editor-disclosure"
        open={draft.release?.state === "PENDING" || undefined}
      >
        <summary>{translate("drafts.schedule")}</summary>
        <div className="space-y-2 pt-2">
          <PublicationDatePicker
            id="private-schedule"
            value={scheduledFor}
            onChange={changeSchedule}
            onValidityChange={setValidSchedule}
            disabled={publicationDisabled}
          />
          <AdminButton
            type="button"
            disabled={
              publicationDisabled || !validSchedule || !scheduleIsFuture
            }
            onClick={requestSchedule}
          >
            {draft.release?.state === "PENDING"
              ? translate("drafts.reschedule")
              : translate("drafts.scheduleAction")}
          </AdminButton>
          <AdminButton
            type="button"
            disabled={publicationDisabled || draft.release?.state !== "PENDING"}
            onClick={() => setConfirmation("cancelSchedule")}
          >
            {translate("drafts.cancelSchedule")}
          </AdminButton>
        </div>
      </details>
      {draft.savedAt && (
        <p>
          {translate("drafts.acknowledgedAt")}{" "}
          <AdminTimestamp value={draft.savedAt} />
        </p>
      )}
      {draft.pending && draft.phase === "error" && (
        <p>{translate("drafts.retryHint")}</p>
      )}
      <details
        className="admin-editor-disclosure"
        open={
          draft.phase === "error" || draft.phase === "conflict" || undefined
        }
      >
        <summary>{translate("drafts.history")}</summary>
        <div className="flex flex-wrap gap-2 mt-2">
          {draft.phase === "error" && (
            <AdminButton
              type="button"
              onClick={() => {
                void draft.save();
              }}
            >
              {translate("drafts.retrySave")}
            </AdminButton>
          )}
          <AdminButton
            type="button"
            disabled={draft.pending || busy || !draft.dirty}
            onClick={() => setConfirmation("local")}
          >
            {translate("drafts.discardLocal")}
          </AdminButton>
          <AdminButton
            type="button"
            disabled={draft.pending || busy || draft.phase === "unsaved"}
            onClick={() => setConfirmation("reset")}
          >
            {translate("drafts.resetToLive")}
          </AdminButton>
          <AdminButton
            type="button"
            disabled={draft.pending || busy}
            onClick={() => setConfirmation("reload")}
          >
            {translate("drafts.reload")}
          </AdminButton>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <Select
            id="private-revision"
            label={translate("drafts.privateHistory")}
            fullWidth
            value={restoreVersion}
            disabled={busy || draft.pending}
            options={[
              { value: "", label: translate("drafts.selectRevision") },
              ...draft.history.map((revision) => ({
                value: String(revision.version),
                label: `${revision.version}: ${revision.title}`,
              })),
            ]}
            onChangeAction={setRestoreVersion}
          />
          <AdminButton
            type="button"
            disabled={
              !restoreVersion ||
              busy ||
              draft.pending ||
              draft.dirty ||
              draft.phase !== "saved"
            }
            onClick={() => setConfirmation("restore")}
          >
            {translate("drafts.restore")}
          </AdminButton>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <Select
            id="legacy-revision"
            label={translate("drafts.legacyHistory")}
            value={legacyRevisionId}
            disabled={busy || draft.pending}
            options={[
              { value: "", label: translate("drafts.selectLegacyRevision") },
              ...draft.legacyHistory.map((revision) => ({
                value: revision.id,
                label: `${formatTimestamp(revision.createdAt)} · ${revision.title}`,
              })),
            ]}
            onChangeAction={setLegacyRevisionId}
          />
          <AdminButton
            type="button"
            disabled={
              !legacyRevisionId ||
              busy ||
              draft.pending ||
              draft.dirty ||
              draft.phase !== "saved"
            }
            onClick={() => setConfirmation("legacy")}
          >
            {translate("drafts.restoreLegacy")}
          </AdminButton>
        </div>
      </details>
      <ConfirmDialog
        open={confirmation !== null}
        title={translate(dialog.title)}
        confirmLabel={translate("general.actions.confirm")}
        onCancelAction={() => setConfirmation(null)}
        onConfirmAction={() => {
          void confirm();
        }}
        loading={busy}
        error={error}
      >
        {translate(dialog.description)}
      </ConfirmDialog>
    </section>
  );
}
