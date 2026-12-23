import {
  DataListLoading,
  DataListScrollableResults,
} from "@/ui/components/DataList";
import { MobileSortControl } from "@/ui/components/DataList/SortableHeader";

import { TaxonomyLoadError } from "./TaxonomyLoadError";
import { TaxonomyTable } from "./TaxonomyTable";

import type {
  TagUsageRow,
  TaxonomyTextTranslate,
  TaxonomyTranslate,
} from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";
import type { TaxonomySelection } from "./use-taxonomy-selection";

type TaxonomyListBodyProps = {
  list: TaxonomyList;
  selection: TaxonomySelection;
  reload: () => void;
  deletingId: string | null;
  onEdit: (tag: TagUsageRow) => void;
  onDelete: (tag: TagUsageRow) => void;
  translate: TaxonomyTranslate;
  taxonomyText: TaxonomyTextTranslate;
};

// Loading, failure, or the sortable table, in that order of precedence.
export function TaxonomyListBody({
  list,
  selection,
  reload,
  deletingId,
  onEdit,
  onDelete,
  translate,
  taxonomyText,
}: TaxonomyListBodyProps) {
  if (list.loading && !list.items.length) {
    return <DataListLoading reserveSpace label={list.listLabel} />;
  }

  if (list.loadError) {
    return (
      <TaxonomyLoadError list={list} reload={reload} translate={translate} />
    );
  }

  return (
    <>
      <MobileSortControl
        label={translate("general.sortBy")}
        directionLabel={translate("general.changeSortDirection")}
        options={[
          { value: "name", label: translate("general.fields.name") },
          { value: "slug", label: translate("general.fields.slug") },
          { value: "usedCount", label: translate("general.navigation.posts") },
        ]}
        value={list.sortColumn}
        direction={list.sortDirection === "desc" ? "desc" : "asc"}
        onFieldAction={list.query.onSortFieldAction}
        onDirectionAction={() => list.query.onSortAction(list.sortColumn)}
      />
      <DataListScrollableResults>
        <TaxonomyTable
          list={list}
          selection={selection}
          deletingId={deletingId}
          onEdit={onEdit}
          onDelete={onDelete}
          translate={translate}
          taxonomyText={taxonomyText}
        />
      </DataListScrollableResults>
    </>
  );
}
