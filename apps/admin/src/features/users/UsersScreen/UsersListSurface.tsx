import listStyles from "@/features/content/ContentList/ContentList.module.css";
import { DataListLoading, DataListSurface } from "@/ui/components/DataList";
import {
  MobileSortControl,
  type useTableSort,
} from "@/ui/components/DataList/SortableHeader";

import { UsersFilterToolbar } from "./UsersFilterToolbar";
import { UsersTable, type UserSortColumn } from "./UsersTable";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserFilters } from "./use-user-filters";
import type { UserRow } from "./UsersScreen.types";

type UsersListSurfaceProps = {
  loading: boolean;
  filters: UserFilters;
  sort: ReturnType<typeof useTableSort<UserSortColumn>>;
  deletingId: string | null;
  onEdit: (id: string) => void;
  onDelete: (user: UserRow) => void;
  translate: AdminTranslate;
};

// The filterable, sortable accounts list; while loading it shows the list placeholder.
export function UsersListSurface({
  loading,
  filters,
  sort,
  deletingId,
  onEdit,
  onDelete,
  translate,
}: UsersListSurfaceProps) {
  if (loading) {
    return <DataListLoading label={translate("users.title").toLowerCase()} />;
  }

  return (
    <div className={listStyles.listSurface}>
      <DataListSurface>
        <UsersFilterToolbar filters={filters} translate={translate} />
        <MobileSortControl
          label={translate("general.sortBy")}
          directionLabel={translate("general.changeSortDirection")}
          options={[
            { value: "account", label: translate("users.account") },
            { value: "role", label: translate("users.role") },
            { value: "verified", label: translate("users.verified") },
            { value: "created", label: translate("general.createdAt") },
          ]}
          value={sort.column}
          direction={sort.direction === "ascending" ? "asc" : "desc"}
          onFieldAction={(column) => sort.toggle(column as UserSortColumn)}
          onDirectionAction={() => sort.toggle(sort.column)}
        />
        <UsersTable
          users={filters.visibleUsers}
          sort={sort}
          deletingId={deletingId}
          onEdit={onEdit}
          onDelete={onDelete}
          translate={translate}
        />
      </DataListSurface>
    </div>
  );
}
