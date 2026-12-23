import { FaPlus } from "react-icons/fa";

import { ListActionBar } from "@/ui/components/DataList/ListActionBar";
import { LinkIconButton } from "@/ui/primitives";

import styles from "./ContentList.module.css";

import type { ContentListModel } from "./use-content-list-model";

/** Header controls: bulk actions for the selection and the create-new link. */
export function ContentListToolbar({
  heading,
  total,
  counts,
  createHref,
  createLabel,
  supportsTags,
  model,
}: {
  heading: string;
  total: number;
  counts?: Parameters<typeof ListActionBar>[0]["counts"];
  createHref: string;
  createLabel: string;
  supportsTags: boolean;
  model: ContentListModel;
}) {
  const { selection, bulk, deletion, canBulk, canBulkDelete } = model;

  return (
    <div className={styles.actions}>
      <ListActionBar
        total={total}
        counts={counts}
        itemLabel={heading.toLowerCase()}
        selectedCount={selection.selected.length}
        onClearAction={selection.clearSelection}
        onPublishAction={canBulk ? () => bulk.askStatus("publish") : undefined}
        onDraftAction={canBulk ? () => bulk.askStatus("draft") : undefined}
        onAddTagAction={
          canBulk && supportsTags ? bulk.bulkTag.askTag : undefined
        }
        onDeleteAction={canBulkDelete ? deletion.askBulkDelete : undefined}
        busy={
          bulk.bulkStatusConfirm.pending || bulk.bulkTag.bulkTagConfirm.pending
        }
      />
      <LinkIconButton
        href={createHref}
        color="primary"
        icon={FaPlus}
        aria-label={createLabel}
      >
        {createLabel}
      </LinkIconButton>
    </div>
  );
}
