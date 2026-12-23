import { useTranslations } from "@/lib/i18n/use-translations";
import { DataListSurface, DataListEmptyRow } from "@/ui/components/DataList";
import ListFilters from "@/ui/components/DataList/ListFilters";
import {
  MobileSortControl,
  QuerySortableHeader,
} from "@/ui/components/DataList/SortableHeader";

import styles from "./ContentList.module.css";
import { ContentListRow } from "./ContentListRow";
import { useSelectAllCheckbox } from "./use-select-all-checkbox";

import type { ContentListQuery } from "@/hooks/useContentList";
import type { RowAction } from "@/ui/components/RowActionsMenu";

import type { ContentListItem } from "./ContentList.types";
import type { ContentSelection } from "./use-content-selection";

type FilterField = {
  name: string;
  label: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
};

/** The filter toolbar and the sortable table of rows, shown once the list has loaded. */
export function ContentListSurface({
  heading,
  items,
  isLoading,
  query,
  fields,
  selection,
  editHrefAction,
  rowActions,
}: {
  heading: string;
  items: ContentListItem[];
  isLoading: boolean;
  query?: ContentListQuery;
  fields: FilterField[];
  selection: ContentSelection;
  editHrefAction: (id: string) => string;
  rowActions: (item: ContentListItem) => RowAction[];
}) {
  const translate = useTranslations();
  const authorLabel = translate("content.author");
  const unassignedAuthorLabel = translate("content.unassigned");

  return (
    <DataListSurface
      adaptive
      reserveSpace
      pendingLabel={isLoading ? heading.toLowerCase() : undefined}
    >
      {query && <ContentListFilters query={query} fields={fields} />}
      <table
        className={`table admin-responsive-table admin-content-table ${styles.table} w-full`}
        role="table"
        aria-label={heading}
      >
        <ContentListHead
          query={query}
          authorLabel={authorLabel}
          selection={selection}
          hasItems={items.length > 0}
        />
        <ContentListBody
          items={items}
          selection={selection}
          editHrefAction={editHrefAction}
          authorLabel={authorLabel}
          unassignedAuthorLabel={unassignedAuthorLabel}
          rowActions={rowActions}
        />
      </table>
    </DataListSurface>
  );
}

function ContentListFilters({
  query,
  fields,
}: {
  query: ContentListQuery;
  fields: FilterField[];
}) {
  const translate = useTranslations();
  const sortColumn = query.values.get("sort") ?? "updatedAt";
  const sortDirection = query.values.get("direction") ?? "desc";

  return (
    <ListFilters
      query={query}
      fields={fields}
      searchWidth="responsive"
      trailingControls={
        <MobileSortControl
          className="admin-content-sort"
          label={translate("content.sortBy")}
          directionLabel={translate("content.changeSortDirection")}
          options={[
            { value: "title", label: translate("general.fields.title") },
            { value: "slug", label: translate("general.fields.slug") },
            { value: "author", label: translate("content.author") },
            { value: "updatedAt", label: translate("general.updatedAt") },
          ]}
          value={sortColumn}
          direction={sortDirection === "asc" ? "asc" : "desc"}
          onFieldAction={query.onSortFieldAction}
          onDirectionAction={() => query.onSortAction(sortColumn)}
        />
      }
    />
  );
}

// A sortable column header when the list has a query; otherwise a plain header cell.
function sortableHeader(
  query: ContentListQuery | undefined,
  column: string,
  label: string,
  className?: string,
) {
  if (!query) {
    return (
      <th scope="col" className={className}>
        {label}
      </th>
    );
  }

  return (
    <QuerySortableHeader
      className={className}
      column={column}
      activeColumn={query.values.get("sort") ?? "updatedAt"}
      direction={query.values.get("direction") === "asc" ? "asc" : "desc"}
      onSortAction={query.onSortAction}
    >
      {label}
    </QuerySortableHeader>
  );
}

function ContentListHead({
  query,
  authorLabel,
  selection,
  hasItems,
}: {
  query?: ContentListQuery;
  authorLabel: string;
  selection: ContentSelection;
  hasItems: boolean;
}) {
  const translate = useTranslations();
  const selectAllRef = useSelectAllCheckbox(
    selection.selected.length > 0 && !selection.allSelected,
  );

  return (
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" className={styles.checkHeader}>
          <input
            ref={selectAllRef}
            type="checkbox"
            className={styles.checkbox}
            aria-label={translate("content.selectAllRows")}
            checked={selection.allSelected}
            disabled={!hasItems}
            onChange={(event) => selection.toggleAll(event.target.checked)}
          />
        </th>
        {sortableHeader(query, "title", translate("general.fields.title"))}
        <th scope="col">{translate("general.status")}</th>
        {sortableHeader(
          query,
          "author",
          authorLabel,
          "admin-content-secondary",
        )}
        {sortableHeader(query, "updatedAt", translate("general.updatedAt"))}
        <th scope="col">
          <span className="sr-only">{translate("general.actionsHeading")}</span>
        </th>
      </tr>
    </thead>
  );
}

function ContentListBody({
  items,
  selection,
  editHrefAction,
  authorLabel,
  unassignedAuthorLabel,
  rowActions,
}: {
  items: ContentListItem[];
  selection: ContentSelection;
  editHrefAction: (id: string) => string;
  authorLabel: string;
  unassignedAuthorLabel: string;
  rowActions: (item: ContentListItem) => RowAction[];
}) {
  const translate = useTranslations();

  return (
    <tbody role="rowgroup">
      {items.length ? (
        items.map((item) => (
          <ContentListRow
            key={item.id}
            item={item}
            isSelected={selection.selected.includes(item.id)}
            editHref={editHrefAction(item.id)}
            authorLabel={authorLabel}
            unassignedAuthorLabel={unassignedAuthorLabel}
            onToggleAction={(checked) => selection.toggleRow(item.id, checked)}
            actions={rowActions(item)}
          />
        ))
      ) : (
        <DataListEmptyRow colSpan={6}>
          {translate("content.noItemsFound")}
        </DataListEmptyRow>
      )}
    </tbody>
  );
}
