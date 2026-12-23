import { useState } from "react";

import { ApiRequestError } from "@/lib/api/client";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useConfirmDialog } from "@/ui/primitives";
import { showToast } from "@/ui/utils";

import { deleteTagAdminAction } from "../tag.client";
import { taxonomyCopy, taxonomyType } from "./taxonomy-copy";

import type { TagUsageRow, TaxonomyTranslate } from "./TaxonomyScreen.types";

type DeletePayload = Pick<TagUsageRow, "id" | "name" | "usedCount">;

type DeleteOptions = {
  isCategory: boolean;
  reload: () => void;
  clearSelection: () => void;
  translate: TaxonomyTranslate;
};

// A category still in use is refused by the API with a conflict and gets its own copy.
function deleteFailure(
  error: unknown,
  isCategory: boolean,
  translate: TaxonomyTranslate,
) {
  if (isCategory && error instanceof ApiRequestError && error.status === 409) {
    return new Error(translate("taxonomy.deleteConflict"));
  }

  return new Error(
    translate(apiErrorMessageKey(error, "taxonomy.deleteError"), {
      item: translate(taxonomyCopy(isCategory).itemName),
    }),
  );
}

// Single and bulk deletion share the same guarded confirmation dialogs.
export function useTaxonomyDelete({
  isCategory,
  reload,
  clearSelection,
  translate,
}: DeleteOptions) {
  const copy = taxonomyCopy(isCategory);
  const type = taxonomyType(isCategory);
  const confirm = useConfirmDialog<DeletePayload>();
  const bulkConfirm = useConfirmDialog<{ ids: string[] }>();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const onConfirmBulkDelete = () => {
    void bulkConfirm.run(async ({ ids }) => {
      try {
        for (const id of ids) {
          await deleteTagAdminAction(id, type);
        }
      } finally {
        clearSelection();
        reload();
      }

      showToast(translate(copy.deleted), "success");
    });
  };

  const onConfirmDelete = () => {
    void confirm.run(async ({ id }) => {
      setDeletingId(id);

      try {
        await deleteTagAdminAction(id, type);
        reload();
        showToast(translate(copy.deleted), "success");
      } catch (error) {
        throw deleteFailure(error, isCategory, translate);
      } finally {
        setDeletingId(null);
      }
    });
  };

  return {
    confirm,
    bulkConfirm,
    deletingId,
    askDelete: (tag: TagUsageRow) =>
      confirm.show({ id: tag.id, name: tag.name, usedCount: tag.usedCount }),
    askBulkDelete: (ids: string[]) => bulkConfirm.show({ ids }),
    onConfirmDelete,
    onConfirmBulkDelete,
  };
}
