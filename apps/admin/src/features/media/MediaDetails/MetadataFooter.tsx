import { type MediaDetails as Asset } from "@nextpress/shared/media";
import { FaCopy, FaExchangeAlt, FaSave, FaTrash } from "react-icons/fa";
import { FaXmark } from "react-icons/fa6";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminAsyncButton, AdminButton } from "@/ui/primitives";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import styles from "./MediaDetails.module.css";
import {
  type MetadataState,
  type useMetadataActions,
} from "./use-metadata-form";

/** The form's cancel and save, then use, copy URL, move, and delete. Delete is unavailable while the file is in use. */
export function MetadataFooter({
  state,
  actions,
  formId,
  onClose,
  onUse,
  onMove,
  documents,
}: {
  state: MetadataState;
  actions: ReturnType<typeof useMetadataActions>;
  formId: string;
  onClose: () => void;
  onUse?: (asset: Asset) => void;
  onMove?: (id: string) => void;
  documents: boolean;
}) {
  const text = useTranslations("media");

  return (
    <div className={styles.footer}>
      <AdminButton type="button" icon={FaXmark} onClick={onClose}>
        {text("cancel")}
      </AdminButton>
      <AdminAsyncButton
        type="submit"
        form={formId}
        color="primary"
        loading={state.saving}
        disabled={!state.dirty || state.saving}
        icon={FaSave}
      >
        {text("save")}
      </AdminAsyncButton>
      <div className={styles.actions}>
        <AssetActions
          state={state}
          actions={actions}
          documents={documents}
          onUse={onUse}
          onMove={onMove}
        />
      </div>
      <DeleteAction state={state} onConfirm={() => void actions.remove()} />
    </div>
  );
}

/** Use in the editor, copy the public URL, and move the file, when the caller offers them. */
function AssetActions({
  state,
  actions,
  documents,
  onUse,
  onMove,
}: {
  state: MetadataState;
  actions: ReturnType<typeof useMetadataActions>;
  documents: boolean;
  onUse?: (asset: Asset) => void;
  onMove?: (id: string) => void;
}) {
  const text = useTranslations("media");

  return (
    <>
      {onUse && (
        <AdminButton
          type="button"
          color="primary"
          onClick={() => onUse(state.asset)}
        >
          {documents ? text("useFile") : text("useImage")}
        </AdminButton>
      )}
      <AdminButton
        type="button"
        variant="ghost"
        icon={FaCopy}
        onClick={() => void actions.copy(state.asset.url, text("copyUrl"))}
      >
        {text("copyUrl")}
      </AdminButton>
      {onMove && (
        <AdminButton
          type="button"
          variant="ghost"
          icon={FaExchangeAlt}
          onClick={() => onMove(state.asset.id)}
        >
          {text("moveFile")}
        </AdminButton>
      )}
    </>
  );
}

/** Opens the delete confirmation; a file in use cannot be deleted, and the reason is the tooltip. */
function DeleteAction({
  state,
  onConfirm,
}: {
  state: MetadataState;
  onConfirm: () => void;
}) {
  const text = useTranslations("media");
  const inUse = state.asset.inUse === true;

  return (
    <>
      <div className={styles.deleteAction}>
        <AdminButton
          type="button"
          variant="ghost"
          color="error"
          icon={FaTrash}
          title={inUse ? text("cannotDeleteInUse") : undefined}
          disabled={state.saving || state.deleting || inUse}
          onClick={() => state.setConfirm(true)}
        >
          {text("delete")}
        </AdminButton>
      </div>
      <MetadataDeleteConfirm state={state} onConfirm={onConfirm} />
      {state.deleteFailure && !state.confirm && (
        <p role="alert" className="text-(--danger-text)">
          {state.deleteFailure}
        </p>
      )}
    </>
  );
}

function MetadataDeleteConfirm({
  state,
  onConfirm,
}: {
  state: MetadataState;
  onConfirm: () => void;
}) {
  const text = useTranslations("media");

  return (
    <ConfirmDialog
      open={state.confirm}
      title={text("deleteTitle")}
      confirmLabel={text("delete")}
      cancelLabel={text("cancel")}
      confirmColor="error"
      loading={state.deleting}
      error={state.deleteFailure}
      onCancelAction={() => state.setConfirm(false)}
      onConfirmAction={onConfirm}
    >
      {text("deleteConfirm")}
    </ConfirmDialog>
  );
}
