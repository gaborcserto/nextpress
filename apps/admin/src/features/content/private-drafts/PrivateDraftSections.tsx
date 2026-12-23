import { useTranslations } from "@/lib/i18n/use-translations";
import {
  useAdminTimestampFormatter,
  AdminTimestamp,
} from "@/lib/settings/admin-date-time";
import { AdminButton } from "@/ui/primitives/Buttons";
import { Select } from "@/ui/primitives/Select";

import PublicationDatePicker from "../PublicationDatePicker/PublicationDatePicker";

import type { ConfirmationKey } from "./private-draft-confirmations";
import type { PrivateSchedule } from "./private-draft-schedule";
import type { PrivateDraftControls } from "./usePrivateDraft";

type Confirm = (key: ConfirmationKey) => void;

const releaseLabels = {
  PENDING: "drafts.release.pending",
  CANCELLED: "drafts.release.cancelled",
  EXECUTED: "drafts.release.executed",
} as const;

export function PublicationSummary({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();

  return (
    <>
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
    </>
  );
}

export function PublicationActions({
  draft,
  disabled,
  onConfirm,
}: {
  draft: PrivateDraftControls;
  disabled: boolean;
  onConfirm: Confirm;
}) {
  const translate = useTranslations();

  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <AdminButton
        type="button"
        disabled={disabled}
        onClick={() => onConfirm("publish")}
      >
        {draft.publicState.status === "PUBLISHED"
          ? translate("drafts.publishChanges")
          : translate("drafts.publish")}
      </AdminButton>
      <AdminButton
        type="button"
        disabled={disabled || draft.publicState.status !== "PUBLISHED"}
        onClick={() => onConfirm("unpublish")}
      >
        {translate("drafts.unpublish")}
      </AdminButton>
    </div>
  );
}

export function ScheduleDisclosure({
  draft,
  schedule,
  disabled,
  onConfirm,
  onRequestSchedule,
}: {
  draft: PrivateDraftControls;
  schedule: PrivateSchedule;
  disabled: boolean;
  onConfirm: Confirm;
  onRequestSchedule: () => void;
}) {
  const translate = useTranslations();
  const pending = draft.release?.state === "PENDING";

  return (
    <details className="admin-editor-disclosure" open={pending || undefined}>
      <summary>{translate("drafts.schedule")}</summary>
      <div className="space-y-2 pt-2">
        <PublicationDatePicker
          id="private-schedule"
          value={schedule.scheduledFor}
          onChange={schedule.changeSchedule}
          onValidityChange={schedule.setValidSchedule}
          disabled={disabled}
        />
        <AdminButton
          type="button"
          disabled={
            disabled || !schedule.validSchedule || !schedule.scheduleIsFuture
          }
          onClick={onRequestSchedule}
        >
          {pending
            ? translate("drafts.reschedule")
            : translate("drafts.scheduleAction")}
        </AdminButton>
        <AdminButton
          type="button"
          disabled={disabled || !pending}
          onClick={() => onConfirm("cancelSchedule")}
        >
          {translate("drafts.cancelSchedule")}
        </AdminButton>
      </div>
    </details>
  );
}

export function HistoryDisclosure({
  draft,
  busy,
  restoreVersion,
  onRestoreVersionChange,
  legacyRevisionId,
  onLegacyRevisionChange,
  onConfirm,
}: {
  draft: PrivateDraftControls;
  busy: boolean;
  restoreVersion: string;
  onRestoreVersionChange: (value: string) => void;
  legacyRevisionId: string;
  onLegacyRevisionChange: (value: string) => void;
  onConfirm: Confirm;
}) {
  const translate = useTranslations();
  const open = draft.phase === "error" || draft.phase === "conflict";

  return (
    <details className="admin-editor-disclosure" open={open || undefined}>
      <summary>{translate("drafts.history")}</summary>
      <HistoryActions draft={draft} busy={busy} onConfirm={onConfirm} />
      <RestoreVersionRow
        draft={draft}
        busy={busy}
        value={restoreVersion}
        onChange={onRestoreVersionChange}
        onConfirm={onConfirm}
      />
      <LegacyRestoreRow
        draft={draft}
        busy={busy}
        value={legacyRevisionId}
        onChange={onLegacyRevisionChange}
        onConfirm={onConfirm}
      />
    </details>
  );
}

function HistoryActions({
  draft,
  busy,
  onConfirm,
}: {
  draft: PrivateDraftControls;
  busy: boolean;
  onConfirm: Confirm;
}) {
  const translate = useTranslations();

  return (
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
        onClick={() => onConfirm("local")}
      >
        {translate("drafts.discardLocal")}
      </AdminButton>
      <AdminButton
        type="button"
        disabled={draft.pending || busy || draft.phase === "unsaved"}
        onClick={() => onConfirm("reset")}
      >
        {translate("drafts.resetToLive")}
      </AdminButton>
      <AdminButton
        type="button"
        disabled={draft.pending || busy}
        onClick={() => onConfirm("reload")}
      >
        {translate("drafts.reload")}
      </AdminButton>
    </div>
  );
}

function RestoreVersionRow({
  draft,
  busy,
  value,
  onChange,
  onConfirm,
}: {
  draft: PrivateDraftControls;
  busy: boolean;
  value: string;
  onChange: (value: string) => void;
  onConfirm: Confirm;
}) {
  const translate = useTranslations();

  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <Select
        id="private-revision"
        label={translate("drafts.privateHistory")}
        fullWidth
        value={value}
        disabled={busy || draft.pending}
        options={[
          { value: "", label: translate("drafts.selectRevision") },
          ...draft.history.map((revision) => ({
            value: String(revision.version),
            label: `${revision.version}: ${revision.title}`,
          })),
        ]}
        onChangeAction={onChange}
      />
      <AdminButton
        type="button"
        disabled={
          !value ||
          busy ||
          draft.pending ||
          draft.dirty ||
          draft.phase !== "saved"
        }
        onClick={() => onConfirm("restore")}
      >
        {translate("drafts.restore")}
      </AdminButton>
    </div>
  );
}

function LegacyRestoreRow({
  draft,
  busy,
  value,
  onChange,
  onConfirm,
}: {
  draft: PrivateDraftControls;
  busy: boolean;
  value: string;
  onChange: (value: string) => void;
  onConfirm: Confirm;
}) {
  const translate = useTranslations();
  const formatTimestamp = useAdminTimestampFormatter();

  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <Select
        id="legacy-revision"
        label={translate("drafts.legacyHistory")}
        value={value}
        disabled={busy || draft.pending}
        options={[
          { value: "", label: translate("drafts.selectLegacyRevision") },
          ...draft.legacyHistory.map((revision) => ({
            value: revision.id,
            label: `${formatTimestamp(revision.createdAt)} · ${revision.title}`,
          })),
        ]}
        onChangeAction={onChange}
      />
      <AdminButton
        type="button"
        disabled={
          !value ||
          busy ||
          draft.pending ||
          draft.dirty ||
          draft.phase !== "saved"
        }
        onClick={() => onConfirm("legacy")}
      >
        {translate("drafts.restoreLegacy")}
      </AdminButton>
    </div>
  );
}
