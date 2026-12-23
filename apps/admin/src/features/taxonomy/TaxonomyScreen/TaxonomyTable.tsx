import { FaFolder, FaTag } from "react-icons/fa";

import { EmptyState } from "@/ui/components/EmptyState";

import { TaxonomyRow } from "./TaxonomyRow";
import { TaxonomyTableHead } from "./TaxonomyTableHead";

import type {
  TagUsageRow,
  TaxonomyTextTranslate,
  TaxonomyTranslate,
} from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";
import type { TaxonomySelection } from "./use-taxonomy-selection";

type TaxonomyTableProps = {
  list: TaxonomyList;
  selection: TaxonomySelection;
  deletingId: string | null;
  onEdit: (tag: TagUsageRow) => void;
  onDelete: (tag: TagUsageRow) => void;
  translate: TaxonomyTranslate;
  taxonomyText: TaxonomyTextTranslate;
};

// The results table. An empty list shows a search-specific or plain empty state.
export function TaxonomyTable({
  list,
  selection,
  deletingId,
  onEdit,
  onDelete,
  translate,
  taxonomyText,
}: TaxonomyTableProps) {
  return (
    <table
      className="table admin-responsive-table admin-bounded-table"
      role="table"
      aria-label={list.heading}
    >
      <TaxonomyTableHead
        list={list}
        selection={selection}
        translate={translate}
      />
      <tbody role="rowgroup">
        {list.items.length ? (
          list.items.map((tag) => (
            <TaxonomyRow
              key={tag.id}
              tag={tag}
              selected={selection.selected.includes(tag.id)}
              onToggle={selection.toggle}
              onEdit={onEdit}
              onDelete={onDelete}
              deleting={Boolean(deletingId)}
              translate={translate}
            />
          ))
        ) : (
          <TaxonomyEmptyRow list={list} taxonomyText={taxonomyText} />
        )}
      </tbody>
    </table>
  );
}

function TaxonomyEmptyRow({
  list,
  taxonomyText,
}: Pick<TaxonomyTableProps, "list" | "taxonomyText">) {
  const { itemLabel, searching, isCategory } = list;

  return (
    <tr role="row" className="admin-table-empty">
      <td role="cell" colSpan={5}>
        <EmptyState
          variant="plain"
          icon={isCategory ? FaFolder : FaTag}
          heading={
            searching
              ? taxonomyText(`${itemLabel}.noMatches`)
              : taxonomyText(`${itemLabel}.heading`)
          }
          description={
            searching
              ? taxonomyText("searchHint")
              : taxonomyText(`${itemLabel}.description`)
          }
        />
      </td>
    </tr>
  );
}
