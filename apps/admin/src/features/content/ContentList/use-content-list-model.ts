import { useTranslations } from "@/lib/i18n/use-translations";

import { contentListFilterFields } from "./content-list-fields";
import { useContentBulkCommands } from "./use-content-bulk-commands";
import { useContentDelete } from "./use-content-delete";
import { useCanDeleteContent } from "./use-content-permission";
import { useContentRowActions } from "./use-content-row-actions";
import { useContentSelection } from "./use-content-selection";
import { useTaxonomyFilterOptions } from "./use-taxonomy-filter-options";

import type { ContentListProps } from "./ContentList.types";

/** Everything the list views need: selection, bulk and delete flows, row actions and filters. */
export function useContentListModel(props: ContentListProps) {
  const translate = useTranslations();
  const canDelete = useCanDeleteContent();
  const taxonomy = useTaxonomyFilterOptions(props.heading === "Posts");
  const selection = useContentSelection(props.items);
  const deletion = useContentDelete({
    selected: selection.selected,
    onDeleteAction: props.onDeleteAction,
    clearSelection: selection.clearSelection,
  });
  const bulk = useContentBulkCommands({
    items: props.items,
    selected: selection.selected,
    clearSelection: selection.clearSelection,
    onBulkAction: props.onBulkAction,
  });
  const rowActions = useContentRowActions({
    editHref: props.editHrefAction,
    onDuplicateAction: props.onDuplicateAction,
    onDeleteAction: props.onDeleteAction,
    deletingId: props.deletingId,
    canDelete,
    deleteItem: deletion.askDelete,
  });

  return {
    selection,
    deletion,
    bulk,
    rowActions,
    fields: contentListFilterFields({
      translate,
      pageTypes: props.pageTypes,
      taxonomy,
    }),
    tags: taxonomy.TAG,
    canBulk: Boolean(props.onBulkAction),
    canBulkDelete: Boolean(props.onDeleteAction) && canDelete,
  };
}

export type ContentListModel = ReturnType<typeof useContentListModel>;
