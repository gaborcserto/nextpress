import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";

import { TaxonomyRowActions } from "./TaxonomyRowActions";

import type { TagUsageRow, TaxonomyTranslate } from "./TaxonomyScreen.types";

type TaxonomyRowProps = {
  tag: TagUsageRow;
  selected: boolean;
  onToggle: (id: string, checked: boolean) => void;
  onEdit: (tag: TagUsageRow) => void;
  onDelete: (tag: TagUsageRow) => void;
  deleting: boolean;
  translate: TaxonomyTranslate;
};

// One tag or category: selection, identity, slug, usage and row actions.
export function TaxonomyRow({
  tag,
  selected,
  onToggle,
  onEdit,
  onDelete,
  deleting,
  translate,
}: TaxonomyRowProps) {
  return (
    <tr
      role="row"
      aria-selected={selected}
      className={selected ? "bg-(--accent-soft)" : undefined}
    >
      <td role="cell" className="w-11">
        <input
          type="checkbox"
          className="checkbox"
          aria-label={translate("content.selectRow", { title: tag.name })}
          checked={selected}
          onChange={(event) => onToggle(tag.id, event.target.checked)}
        />
      </td>
      <td role="cell" className="admin-table-identity font-semibold">
        <TruncatedText value={tag.name} />
      </td>
      <td role="cell">
        <span aria-hidden="true" className="admin-cell-label">
          {translate("general.fields.slug")}
        </span>
        <TruncatedText value={tag.slug} />
      </td>
      <td role="cell" className="tabular-nums">
        <span aria-hidden="true" className="admin-cell-label">
          {translate("general.navigation.posts")}
        </span>
        {tag.usedCount}
        {tag.usedCount === 0 && (
          <span className="admin-badge admin-badge-muted ms-2">
            {translate("taxonomy.unused")}
          </span>
        )}
      </td>
      <td role="cell" className="admin-table-actions">
        <TaxonomyRowActions
          tag={tag}
          deleting={deleting}
          onEdit={onEdit}
          onDelete={onDelete}
          translate={translate}
        />
      </td>
    </tr>
  );
}
