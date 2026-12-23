import { useTranslations } from "@/lib/i18n/use-translations";
import { DataListLoading } from "@/ui/components/DataList";
import { AdminButton, Alert } from "@/ui/primitives";

import { ContentBulkNotice } from "./ContentBulkNotice";
import styles from "./ContentList.module.css";
import { ContentListSurface } from "./ContentListSurface";

import type { BulkNotice } from "./ContentBulkNotice";
import type { ContentListItem, ContentListProps } from "./ContentList.types";
import type { ContentListModel } from "./use-content-list-model";

/** Status messages and the list itself: a loading state, an error with retry, or the table. */
export function ContentListContent({
  heading,
  items,
  isLoading,
  error,
  onRetryAction,
  query,
  editHrefAction,
  model,
}: {
  heading: string;
  items: ContentListItem[];
  isLoading: boolean;
  error?: string;
  onRetryAction?: ContentListProps["onRetryAction"];
  query?: ContentListProps["query"];
  editHrefAction: (id: string) => string;
  model: ContentListModel;
}) {
  const { bulk } = model;

  return (
    <>
      <ContentListNotices
        notice={bulk.bulkNotice}
        onDismissAction={bulk.dismissNotice}
        error={error}
        onRetryAction={onRetryAction}
      />
      {isLoading && !items.length ? (
        <DataListLoading reserveSpace label={heading.toLowerCase()} />
      ) : (
        !error && (
          <div className={styles.listSurface}>
            <ContentListSurface
              heading={heading}
              items={items}
              isLoading={isLoading}
              query={query}
              fields={model.fields}
              selection={model.selection}
              editHrefAction={editHrefAction}
              rowActions={model.rowActions}
            />
          </div>
        )
      )}
    </>
  );
}

/** Outcome of the last bulk command and any load failure, each with its own action. */
function ContentListNotices({
  notice,
  onDismissAction,
  error,
  onRetryAction,
}: {
  notice: BulkNotice | null;
  onDismissAction: () => void;
  error?: string;
  onRetryAction?: () => void;
}) {
  const translate = useTranslations();

  return (
    <>
      {notice && (
        <ContentBulkNotice
          notice={notice}
          dismissLabel={translate("content.dismissNotice")}
          onDismissAction={onDismissAction}
        />
      )}
      {error && (
        <div className="space-y-3">
          <Alert status="error" message={error} />
          {onRetryAction && (
            <AdminButton onClick={onRetryAction}>
              {translate("general.actions.retry")}
            </AdminButton>
          )}
        </div>
      )}
    </>
  );
}
