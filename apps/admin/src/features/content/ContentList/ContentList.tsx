import DataListPagination from "@/ui/components/DataList/DataListPagination";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import {
  ContentBulkStatusDialog,
  ContentBulkTagDialog,
} from "./ContentBulkDialogs";
import { ContentDeleteDialogs } from "./ContentDeleteDialogs";
import { ContentListContent } from "./ContentListContent";
import { ContentListToolbar } from "./ContentListToolbar";
import { useContentListModel } from "./use-content-list-model";

import type { ContentListProps } from "./ContentList.types";

/**
 * Reusable admin list view for content items (Pages, Posts, etc.).
 * Renders the Admin content table with optional columns.
 *
 * Layout/behavior is loosely inspired by the WordPress admin lists.
 */
export default function ContentList(props: ContentListProps) {
  const {
    heading,
    createHref,
    createLabel,
    editHrefAction,
    items,
    isLoading = false,
    error,
    pagination,
    query,
    onRetryAction,
    supportsTags = false,
  } = props;
  const model = useContentListModel(props);

  return (
    <AdminPageLayout
      title={heading}
      actions={
        <ContentListToolbar
          heading={heading}
          total={pagination?.metadata?.total ?? items.length}
          counts={pagination?.metadata?.counts}
          createHref={createHref}
          createLabel={createLabel}
          supportsTags={supportsTags}
          model={model}
        />
      }
    >
      <ContentListContent
        heading={heading}
        items={items}
        isLoading={isLoading}
        error={error}
        onRetryAction={onRetryAction}
        query={query}
        editHrefAction={editHrefAction}
        model={model}
      />

      {pagination && (
        <DataListPagination heading={heading} pagination={pagination} />
      )}

      <ContentDeleteDialogs deletion={model.deletion} />
      <ContentBulkStatusDialog bulk={model.bulk} />
      <ContentBulkTagDialog bulk={model.bulk} tags={model.tags} />
    </AdminPageLayout>
  );
}
