import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useConfirmDialog } from "@/ui/primitives";

import { buildBulkNotice } from "./ContentBulkNotice";

import type {
  BulkContentCommand,
  BulkContentResult,
} from "@nextpress/shared/api-contracts";

import type { BulkNotice } from "./ContentBulkNotice";
import type { ContentListItem } from "./ContentList.types";

type BulkStatusPayload = { action: "publish" | "draft"; ids: string[] };
type BulkTagPayload = { ids: string[] };
type ApplyBulkCommand = (command: BulkContentCommand) => Promise<void>;

// Sends the working version of each selected row, so the server can reject stale edits.
function bulkItems(items: readonly ContentListItem[], ids: readonly string[]) {
  return items
    .filter(({ id }) => ids.includes(id))
    .map(({ id, workingVersion }) => ({
      id,
      expectedVersion: workingVersion,
    }));
}

/** Bulk publish and draft. Each command reports per-item outcomes and clears the selection. */
export function useContentBulkCommands({
  items,
  selected,
  clearSelection,
  onBulkAction,
}: {
  items: readonly ContentListItem[];
  selected: readonly string[];
  clearSelection: () => void;
  onBulkAction?: (command: BulkContentCommand) => Promise<BulkContentResult>;
}) {
  const translate = useTranslations();
  const bulkStatusConfirm = useConfirmDialog<BulkStatusPayload>();
  const [bulkNotice, setBulkNotice] = useState<BulkNotice | null>(null);

  const applyCommand: ApplyBulkCommand = async (command) => {
    if (!onBulkAction) {
      return;
    }

    const result = await onBulkAction(command);

    setBulkNotice(buildBulkNotice(result, items, translate));
    clearSelection();
  };

  const askStatus = (action: BulkStatusPayload["action"]) =>
    bulkStatusConfirm.show({ action, ids: [...selected] });

  const confirmStatus = () => {
    void bulkStatusConfirm.run(({ action, ids }) =>
      applyCommand({ action, items: bulkItems(items, ids) }),
    );
  };

  const bulkTag = useBulkTagCommand({
    items,
    selected,
    applyCommand,
  });

  return {
    bulkStatusConfirm,
    bulkNotice,
    dismissNotice: () => setBulkNotice(null),
    askStatus,
    confirmStatus,
    bulkTag,
  };
}

/** Add-tag to the selection; the tag chosen in the dialog is required before the command runs. */
function useBulkTagCommand({
  items,
  selected,
  applyCommand,
}: {
  items: readonly ContentListItem[];
  selected: readonly string[];
  applyCommand: ApplyBulkCommand;
}) {
  const translate = useTranslations();
  const bulkTagConfirm = useConfirmDialog<BulkTagPayload>();
  const [bulkTagId, setBulkTagId] = useState("");

  const askTag = () => {
    setBulkTagId("");
    bulkTagConfirm.show({ ids: [...selected] });
  };

  const confirmTag = () => {
    void bulkTagConfirm.run(async ({ ids }) => {
      if (!bulkTagId) {
        throw new Error(translate("content.bulkTagRequired"));
      }

      await applyCommand({
        action: "addTag",
        tagId: bulkTagId,
        items: bulkItems(items, ids),
      });
    });
  };

  return { bulkTagConfirm, bulkTagId, setBulkTagId, askTag, confirmTag };
}

export type ContentBulkCommands = ReturnType<typeof useContentBulkCommands>;
