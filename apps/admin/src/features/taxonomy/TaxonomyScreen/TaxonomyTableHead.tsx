import { QuerySortableHeader } from "@/ui/components/DataList/SortableHeader";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";
import type { TaxonomySelection } from "./use-taxonomy-selection";

type TaxonomyTableHeadProps = {
  list: TaxonomyList;
  selection: TaxonomySelection;
  translate: TaxonomyTranslate;
};

const sortColumns = ["name", "slug", "usedCount"] as const;

// Column headers with the select-all checkbox and sortable names.
export function TaxonomyTableHead({
  list,
  selection,
  translate,
}: TaxonomyTableHeadProps) {
  const direction = list.sortDirection === "desc" ? "desc" : "asc";

  return (
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" className="w-11">
          <input
            type="checkbox"
            className="checkbox"
            aria-label={translate("content.selectAllRows")}
            checked={selection.allSelected}
            disabled={list.items.length === 0}
            onChange={(event) => selection.toggleAll(event.target.checked)}
          />
        </th>
        {sortColumns.map((column) => (
          <QuerySortableHeader
            key={column}
            column={column}
            activeColumn={list.sortColumn}
            direction={direction}
            onSortAction={list.query.onSortAction}
          >
            {column === "usedCount"
              ? translate("general.navigation.posts")
              : column === "name"
                ? translate("general.fields.name")
                : translate("general.fields.slug")}
          </QuerySortableHeader>
        ))}
        <th scope="col">
          <span className="sr-only">{translate("general.actionsHeading")}</span>
        </th>
      </tr>
    </thead>
  );
}
