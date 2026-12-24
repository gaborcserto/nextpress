import { useTranslations } from "@/lib/i18n/use-translations";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";
import { Section } from "@/ui/primitives/Section";

import { usePrivateDraftActions } from "./private-draft-actions";
import { recoveryConfirmation } from "./private-draft-confirmations";
import {
  HistoryDisclosure,
  PublicationActions,
  PublicationFacts,
  ScheduleDisclosure,
} from "./PrivateDraftSections";
import styles from "./PrivateDraftStatus.module.css";

import type { PrivateDraftActions } from "./private-draft-actions";
import type { PrivateDraftControls } from "./usePrivateDraft";

export { PrivateDraftRecovery } from "./PrivateDraftRecovery";

/** Publication, scheduled release, saved history and recovery actions for a private draft. */
export function PrivateDraftStatus({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();
  const actions = usePrivateDraftActions(draft);
  const publicationDisabled = isPublicationLocked(draft, actions.busy);

  return (
    <div id="private-publication">
      <Section title={translate("drafts.title")} className={styles.panel}>
        <div className={styles.body}>
          <PublicationFacts draft={draft} />
          <PublicationMessage draft={draft} />
          <PublicationActions
            draft={draft}
            disabled={publicationDisabled}
            onConfirm={actions.setConfirmation}
          />
          <div className={styles.disclosures}>
            <ScheduleDisclosure
              draft={draft}
              schedule={actions.schedule}
              disabled={publicationDisabled}
              onConfirm={actions.setConfirmation}
              onRequestSchedule={actions.requestSchedule}
            />
            <HistoryDisclosure
              draft={draft}
              busy={actions.busy}
              restoreVersion={actions.restoreVersion}
              onRestoreVersionChange={actions.setRestoreVersion}
              legacyRevisionId={actions.legacyRevisionId}
              onLegacyRevisionChange={actions.setLegacyRevisionId}
              onConfirm={actions.setConfirmation}
            />
          </div>
        </div>
      </Section>
      <PrivateDraftConfirmation actions={actions} />
    </div>
  );
}

/**
 * Contextual guidance only: a failed save needs a retry before anything else, and unsaved or
 * pending edits explain why publication is unavailable. Otherwise the panel shows no prose.
 */
function PublicationMessage({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();

  if (draft.pending && draft.phase === "error") {
    return <p className={styles.message}>{translate("drafts.retryHint")}</p>;
  }

  if (isEditingLocked(draft)) {
    return <p className={styles.message}>{translate("drafts.publishHint")}</p>;
  }

  return null;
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

// Unsaved, pending or not-yet-saved private content: publication waits for a saved draft.
function isEditingLocked(draft: PrivateDraftControls) {
  return (
    draft.pending ||
    draft.dirty ||
    draft.phase !== "saved" ||
    draft.version === 0
  );
}

function isPublicationLocked(draft: PrivateDraftControls, busy: boolean) {
  return busy || isEditingLocked(draft);
}
