import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { AdminButton } from "@/ui/primitives/Buttons";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import { recoveryConfirmation } from "./private-draft-confirmations";

import type { PrivateDraftControls } from "./usePrivateDraft";

/** Shown when the editor opens over a private draft that differs from the live page. */
export function PrivateDraftRecovery({
  draft,
}: {
  draft: PrivateDraftControls;
}) {
  const translate = useTranslations();
  const discard = useDiscardRecovery(draft);

  return (
    <section
      className="admin-private-draft"
      aria-label={translate("drafts.recover")}
    >
      <RecoverySummary draft={draft} />
      <div className="flex flex-wrap gap-2 mt-2">
        <AdminButton
          type="button"
          disabled={discard.busy}
          onClick={draft.recover}
        >
          {translate("drafts.recover")}
        </AdminButton>
        <AdminButton
          type="button"
          disabled={discard.busy || draft.pending}
          onClick={() => discard.setOpen(true)}
        >
          {translate("drafts.discardRecovery")}
        </AdminButton>
      </div>
      <ConfirmDialog
        open={discard.open}
        title={translate("drafts.discardRecoveryTitle")}
        confirmLabel={translate("drafts.discardRecovery")}
        onCancelAction={() => discard.setOpen(false)}
        onConfirmAction={() => {
          void discard.run();
        }}
        loading={discard.busy}
        error={discard.error}
      >
        {translate(recoveryConfirmation.reset.description)}
      </ConfirmDialog>
    </section>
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

function RecoverySummary({ draft }: { draft: PrivateDraftControls }) {
  const translate = useTranslations();

  return (
    <>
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
    </>
  );
}
