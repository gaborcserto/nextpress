import { useRouter } from "next/navigation";
import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import type { AdminMessageKey } from "@/lib/i18n/messages";
import type { RowAction } from "@/ui/components/RowActionsMenu";

import type { ContentListItem } from "./ContentList.types";

type Translate = (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;

type RowActionOptions = {
  translate: Translate;
  editHref: (id: string) => string;
  canDuplicate: boolean;
  duplicatingId: string | null;
  duplicate: (item: ContentListItem) => void;
  canDelete: boolean;
  deletingId?: string | null;
  deleteItem: ((id: string, title: string) => void) | undefined;
  router: { push: (href: string) => void };
};

/** Edit always; duplicate and delete appear only when the list offers them, and system rows lock them. */
function buildRowActions(
  item: ContentListItem,
  {
    translate,
    editHref,
    canDuplicate,
    duplicatingId,
    duplicate,
    canDelete,
    deletingId,
    deleteItem,
    router,
  }: RowActionOptions,
): RowAction[] {
  const actions: RowAction[] = [
    {
      key: "edit",
      label: translate("general.actions.edit"),
      onSelectAction: () => router.push(editHref(item.id)),
    },
  ];

  if (canDuplicate) {
    const systemLocked = item.systemPage === true;

    actions.push({
      key: "duplicate",
      label: translate("content.duplicate"),
      disabled: systemLocked || duplicatingId === item.id,
      disabledReason: systemLocked
        ? translate("content.systemDuplicateDisabled")
        : undefined,
      onSelectAction: () => duplicate(item),
    });
  }

  if (deleteItem && canDelete) {
    const systemLocked = item.canDelete === false;

    actions.push({
      key: "delete",
      label: translate("general.actions.delete"),
      danger: true,
      disabled: systemLocked || deletingId === item.id,
      disabledReason: systemLocked
        ? translate("content.systemDeleteDisabled")
        : undefined,
      onSelectAction: () => deleteItem(item.id, item.title),
    });
  }

  return actions;
}

/** Builds each row's menu and runs duplicate, which opens the new copy in the editor. */
export function useContentRowActions({
  editHref,
  onDuplicateAction,
  onDeleteAction,
  deletingId,
  canDelete,
  deleteItem,
}: {
  editHref: (id: string) => string;
  onDuplicateAction?: (id: string) => Promise<string>;
  onDeleteAction?: (id: string) => Promise<void>;
  deletingId?: string | null;
  canDelete: boolean;
  deleteItem: (id: string, title: string) => void;
}) {
  const translate = useTranslations();
  const router = useRouter();
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  async function duplicateItem(item: ContentListItem) {
    if (!onDuplicateAction) {
      return;
    }

    setDuplicatingId(item.id);

    try {
      const copyId = await onDuplicateAction(item.id);

      showToast(translate("content.duplicated"), "success");
      router.push(editHref(copyId));
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : translate("content.duplicateError"),
        "error",
      );
    } finally {
      setDuplicatingId(null);
    }
  }

  return (item: ContentListItem) =>
    buildRowActions(item, {
      translate,
      editHref,
      canDuplicate: Boolean(onDuplicateAction),
      duplicatingId,
      duplicate: (row) => void duplicateItem(row),
      canDelete: canDelete && Boolean(onDeleteAction),
      deletingId,
      deleteItem,
      router,
    });
}
