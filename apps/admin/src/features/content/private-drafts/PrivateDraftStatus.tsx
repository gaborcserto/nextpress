import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import { usePrivateDraftActions } from "./private-draft-actions";
import { recoveryConfirmation } from "./private-draft-confirmations";
import {
  HistoryDisclosure,
  PublicationActions,
  PublicationSummary,
  ScheduleDisclosure,
} from "./PrivateDraftSections";

import type { PrivateDraftActions } from "./private-draft-actions";
import type { PrivateDraftControls } from "./usePrivateDraft";

export { PrivateDraftRecovery } from "./PrivateDraftRecovery";

/** Publication, scheduled release, saved history and recovery actions for a private draft. */
export function PrivateDraftStatus({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();
  const actions = usePrivateDraftActions(draft);
  const publicationDisabled = isPublicationLocked(draft, actions.busy);

  return (
    <section
      className="admin-private-draft"
      id="private-publication"
      aria-label={translate("drafts.title")}
    >
      <h2 className="font-semibold">{translate("drafts.title")}</h2>
      <PublicationSummary draft={draft} />
      <PublicationActions
        draft={draft}
        disabled={publicationDisabled}
        onConfirm={actions.setConfirmation}
      />
      <ScheduleDisclosure
        draft={draft}
        schedule={actions.schedule}
        disabled={publicationDisabled}
        onConfirm={actions.setConfirmation}
        onRequestSchedule={actions.requestSchedule}
      />
      {draft.savedAt && (
        <p>
          {translate("drafts.acknowledgedAt")}{" "}
          <AdminTimestamp value={draft.savedAt} />
        </p>
      )}
      {draft.pending && draft.phase === "error" && (
        <p>{translate("drafts.retryHint")}</p>
      )}
      <HistoryDisclosure
        draft={draft}
        busy={actions.busy}
        restoreVersion={actions.restoreVersion}
        onRestoreVersionChange={actions.setRestoreVersion}
        legacyRevisionId={actions.legacyRevisionId}
        onLegacyRevisionChange={actions.setLegacyRevisionId}
        onConfirm={actions.setConfirmation}
      />
      <PrivateDraftConfirmation actions={actions} />
    </section>
  );
}

/** Confirmation dialog for the action currently requested from the status panel. */
function PrivateDraftConfirmation({
  actions,
}: {
  actions: PrivateDraftActions;
}) {
  const translate = useTranslations();
  const dialog = recoveryConfirmation[actions.confirmation ?? "reload"];

  return (
    <ConfirmDialog
      open={actions.confirmation !== null}
      title={translate(dialog.title)}
      confirmLabel={translate("general.actions.confirm")}
      onCancelAction={() => actions.setConfirmation(null)}
      onConfirmAction={actions.confirm}
      loading={actions.busy}
      error={actions.error ? translate(actions.error) : ""}
    >
      {translate(dialog.description)}
    </ConfirmDialog>
  );
}

function isPublicationLocked(draft: PrivateDraftControls, busy: boolean) {
  return (
    busy ||
    draft.pending ||
    draft.dirty ||
    draft.phase !== "saved" ||
    draft.version === 0
  );
}
