import { useConfirmDialog } from "@/ui/primitives";

type ConfirmPayload = { id: string; title: string };
type BulkConfirmPayload = { ids: string[] };

/** Single and bulk delete share the server handler; the dialogs only confirm and report failures. */
export function useContentDelete({
  selected,
  onDeleteAction,
  clearSelection,
}: {
  selected: readonly string[];
  onDeleteAction?: (id: string) => Promise<void>;
  clearSelection: () => void;
}) {
  const confirm = useConfirmDialog<ConfirmPayload>();
  const bulkConfirm = useConfirmDialog<BulkConfirmPayload>();

  const askDelete = (id: string, title: string) => confirm.show({ id, title });

  const askBulkDelete = () => bulkConfirm.show({ ids: [...selected] });

  const confirmDelete = () => {
    if (!onDeleteAction) {
      return;
    }

    void confirm.run(({ id }) => onDeleteAction(id));
  };

  const confirmBulkDelete = () => {
    if (!onDeleteAction) {
      return;
    }

    void bulkConfirm.run(async ({ ids }) => {
      for (const id of ids) {
        await onDeleteAction(id);
      }

      clearSelection();
    });
  };

  return {
    confirm,
    bulkConfirm,
    askDelete,
    askBulkDelete,
    confirmDelete,
    confirmBulkDelete,
  };
}

export type ContentDelete = ReturnType<typeof useContentDelete>;
