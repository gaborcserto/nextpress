import { useTranslations } from "@/lib/i18n/use-translations";
import { RelativeTime } from "@/lib/settings/admin-date-time";
import { RowActionButtons } from "@/ui/components/RowActionsMenu";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";

import styles from "./ContentList.module.css";
import ListDate from "./ListDate";
import { StatusPill } from "../publication/StatusPill";

import type { RowAction } from "@/ui/components/RowActionsMenu";

import type { ContentListItem } from "./ContentList.types";

/** One table row: selection, identity, publication timing, author, last change and row actions. */
export function ContentListRow({
  item,
  isSelected,
  editHref,
  authorLabel,
  unassignedAuthorLabel,
  onToggleAction,
  actions,
}: {
  item: ContentListItem;
  isSelected: boolean;
  editHref: string;
  authorLabel: string;
  unassignedAuthorLabel: string;
  onToggleAction: (checked: boolean) => void;
  actions: RowAction[];
}) {
  const translate = useTranslations();
  const authorName = item.authorName || null;

  return (
    <tr
      role="row"
      aria-selected={isSelected}
      className={isSelected ? styles.selectedRow : undefined}
    >
      <td role="cell" className={styles.checkCell}>
        <input
          type="checkbox"
          className={styles.checkbox}
          aria-label={translate("content.selectRow", { title: item.title })}
          checked={isSelected}
          onChange={(event) => onToggleAction(event.target.checked)}
        />
      </td>
      <IdentityCell item={item} editHref={editHref} />

      <PublicationCell item={item} />

      <AuthorCell
        authorName={authorName}
        authorLabel={authorLabel}
        unassignedAuthorLabel={unassignedAuthorLabel}
      />

      <ModifiedCell item={item} />

      <td role="cell" className="admin-table-actions">
        <RowActionButtons
          label={translate("content.rowActions", { title: item.title })}
          actions={actions}
        />
      </td>
    </tr>
  );
}

function PublicationCell({ item }: { item: ContentListItem }) {
  const translate = useTranslations();

  return (
    <td role="cell">
      <span className="admin-cell-label" aria-hidden="true">
        {translate("general.status")}
      </span>
      <StatusPill status={item.publicationState} />
      <div className="admin-publication-timing">
        {item.publicationState === "PUBLISHED" && (
          <div>
            <ListDate value={item.publishedAt} />
          </div>
        )}
        {item.scheduledAt && (
          <div>
            <ListDate value={item.scheduledAt} />
          </div>
        )}
        {item.publicationState === "DRAFT" && (
          <p className={styles.statusNote}>
            {translate("content.notPublished")}
          </p>
        )}
      </div>
    </td>
  );
}

function ModifiedCell({ item }: { item: ContentListItem }) {
  const translate = useTranslations();

  return (
    <td role="cell" className={styles.modified}>
      <span className="admin-cell-label" aria-hidden="true">
        {translate("general.updatedAt")}
      </span>
      {item.updatedAt ? (
        <RelativeTime value={item.updatedAt} />
      ) : (
        <ListDate value={item.updatedAt} />
      )}
    </td>
  );
}

/** Title with its system badge, plus the public path and page type. */
function IdentityCell({
  item,
  editHref,
}: {
  item: ContentListItem;
  editHref: string;
}) {
  const translate = useTranslations();

  return (
    <th scope="row" role="rowheader" className="admin-table-identity">
      <div className="flex min-w-0 items-center gap-2">
        <TruncatedText
          className="max-w-[32rem] font-semibold"
          href={editHref}
          value={item.title}
        />
        {item.systemPage && (
          <span className="admin-badge admin-badge-info shrink-0">
            {translate("content.systemPage")}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-baseline gap-1 text-sm text-(--text-muted)">
        <TruncatedText value={item.publicPath ?? `/${item.slug}`} />
        {item.typeLabel && (
          <span className="shrink-0">&middot; {item.typeLabel}</span>
        )}
      </div>
    </th>
  );
}

/** Author name, or the unassigned label when the content has no author. */
function AuthorCell({
  authorName,
  authorLabel,
  unassignedAuthorLabel,
}: {
  authorName: string | null;
  authorLabel: string;
  unassignedAuthorLabel: string;
}) {
  return (
    <td role="cell" className="admin-content-author admin-content-secondary">
      <span className="admin-cell-label" aria-hidden="true">
        {authorLabel}
      </span>
      {authorName ? (
        <TruncatedText value={authorName} />
      ) : (
        <span
          className="text-(--text-muted)"
          aria-label={unassignedAuthorLabel}
        >
          —
        </span>
      )}
    </td>
  );
}
