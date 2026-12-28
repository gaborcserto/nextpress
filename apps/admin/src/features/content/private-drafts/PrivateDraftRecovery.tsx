import { formatSiteDateTime } from "@nextpress/shared/site-date-time";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { FaExclamationTriangle, FaHistory } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminTimestamp,
  useAdminDateLocale,
  useAdminSiteDateTime,
} from "@/lib/settings/admin-date-time";
import { useModalDialog } from "@/ui/hooks/useModalDialog";
import { AdminButton } from "@/ui/primitives/Buttons";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import styles from "./PrivateDraftRecovery.module.css";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { PrivateDraftControls } from "./usePrivateDraft";

export type RecoveryContentType = "homepage" | "page" | "post";

export const contentTypeLabels = {
  homepage: "drafts.recovery.contentType.homepage",
  page: "drafts.recovery.contentType.page",
  post: "drafts.recovery.contentType.post",
} as const satisfies Record<RecoveryContentType, AdminMessageKey>;

/**
 * Recovery prompt over the editor when a saved private draft is open. Only the two explicit
 * choices settle it: Escape and backdrop clicks are ignored, so nothing is restored or discarded
 * by accident. Restoring keeps the draft and never publishes it; the other choice discards it
 * after a confirmation.
 */
export function PrivateDraftRecovery({
  draft,
  contentType,
}: {
  draft: PrivateDraftControls;
  contentType: RecoveryContentType;
}) {
  const translate = useTranslations();
  const dialog = useModalDialog(true);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const copy = useRecoveryCopy(draft, contentType);
  const discard = useDiscardRecovery(draft);

  // The non-destructive choice takes focus; the discard action is never focused on open.
  useLayoutEffect(() => {
    restoreRef.current?.focus();
  }, []);

  return (
    <>
      <dialog
        ref={dialog}
        className={`admin-dialog ${styles.dialog}`}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={(event) => event.preventDefault()}
      >
        <div className={styles.heading}>
          <FaExclamationTriangle aria-hidden="true" className={styles.icon} />
          <h2 id={titleId} className="text-lg font-semibold wrap-anywhere">
            {copy.title}
          </h2>
        </div>
        <div id={descriptionId} className={styles.copy}>
          {copy.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <RecoveryDetails draft={draft} />
        <div className={styles.actions}>
          <AdminButton
            ref={restoreRef}
            type="button"
            color="primary"
            icon={FaHistory}
            disabled={discard.busy}
            onClick={draft.recover}
          >
            {translate("drafts.recovery.restore")}
          </AdminButton>
          <AdminButton
            type="button"
            variant="outline"
            disabled={discard.busy}
            onClick={() => discard.setOpen(true)}
          >
            {translate("drafts.recovery.useCurrent")}
          </AdminButton>
        </div>
      </dialog>
      <ConfirmDialog
        open={discard.open}
        title={translate("drafts.recovery.discardTitle")}
        confirmLabel={translate("drafts.recovery.discardConfirm")}
        confirmColor="error"
        onCancelAction={() => discard.setOpen(false)}
        onConfirmAction={() => {
          void discard.run();
        }}
        loading={discard.busy}
        error={discard.error}
      >
        {translate("drafts.recovery.discardDescription")}
      </ConfirmDialog>
    </>
  );
}

/**
 * The heading and paragraphs for the two recovery states. A draft based on an older version asks
 * which version to continue; the saved time is shown only when the server recorded one.
 */
function useRecoveryCopy(
  draft: PrivateDraftControls,
  contentType: RecoveryContentType,
) {
  const translate = useTranslations();
  const settings = useAdminSiteDateTime();
  const locale = useAdminDateLocale();
  const savedAt = draft.savedAt;
  const when = savedAt
    ? {
        date: formatSiteDateTime(savedAt, settings, locale, "date"),
        time: formatSiteDateTime(savedAt, settings, locale, "time"),
      }
    : null;

  if (draft.sourceChanged) {
    const label = translate(contentTypeLabels[contentType]);

    return {
      title: translate("drafts.recovery.olderVersion.title"),
      paragraphs: [
        when
          ? translate("drafts.recovery.olderVersion.dated", {
              ...when,
              contentType: label,
            })
          : translate("drafts.recovery.olderVersion.undated", {
              contentType: label,
            }),
        translate("drafts.recovery.olderVersion.question"),
      ],
    };
  }

  return {
    title: translate("drafts.recovery.unsaved.title"),
    paragraphs: [
      when
        ? translate("drafts.recovery.unsaved.dated", when)
        : translate("drafts.recovery.unsaved.undated"),
    ],
  };
}

/** Technical facts for the editor who wants them, collapsed by default. */
function RecoveryDetails({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();

  return (
    <details className={styles.details}>
      <summary>{translate("drafts.recovery.details")}</summary>
      <dl className={styles.facts}>
        <dt>{translate("drafts.recovery.revision")}</dt>
        <dd>{draft.version}</dd>
        <dt>{translate("drafts.recovery.savedAt")}</dt>
        <dd>
          {draft.savedAt ? (
            <AdminTimestamp value={draft.savedAt} />
          ) : (
            translate("drafts.saveTimeUnavailable")
          )}
        </dd>
        <dt>{translate("drafts.recovery.contentTitle")}</dt>
        <dd>{draft.savedPreview.title}</dd>
        {draft.sourceChanged && (
          <>
            <dt>{translate("drafts.recovery.currentVersion")}</dt>
            <dd>{translate("drafts.recovery.currentChanged")}</dd>
          </>
        )}
      </dl>
    </details>
  );
}

/** Discarding the recovered private draft resets it to the live source, after the user confirms. */
function useDiscardRecovery(draft: PrivateDraftControls) {
  const translate = useTranslations();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");

    try {
      await draft.reset();
      setOpen(false);
    } catch {
      setError(translate("drafts.discardFailed"));
    } finally {
      setBusy(false);
    }
  }

  return { open, setOpen, busy, error, run };
}
