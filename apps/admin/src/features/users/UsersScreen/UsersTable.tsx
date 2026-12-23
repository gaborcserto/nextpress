import {
  DataListEmptyRow,
  DataListScrollableResults,
} from "@/ui/components/DataList";

import { UserRow } from "./UserRow";
import { UsersTableHead } from "./UsersTableHead";

import type { AdminTranslate } from "@/lib/i18n/messages";
import type { useTableSort } from "@/ui/components/DataList/SortableHeader";

import type { UserRow as UserRecord } from "./UsersScreen.types";

export type UserSortColumn = "account" | "role" | "verified" | "created";

type UsersTableProps = {
  users: UserRecord[];
  sort: ReturnType<typeof useTableSort<UserSortColumn>>;
  deletingId: string | null;
  onEdit: (id: string) => void;
  onDelete: (user: UserRecord) => void;
  translate: AdminTranslate;
};

// The accounts table with sortable column headers and an empty row when nothing matches.
export function UsersTable({
  users,
  sort,
  deletingId,
  onEdit,
  onDelete,
  translate,
}: UsersTableProps) {
  return (
    <DataListScrollableResults>
      <table
        className="table admin-responsive-table admin-bounded-table w-full"
        role="table"
        aria-label={translate("users.all")}
      >
        <UsersTableHead sort={sort} translate={translate} />
        <tbody role="rowgroup">
          {users.length ? (
            users.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                deleting={Boolean(deletingId)}
                onEdit={onEdit}
                onDelete={onDelete}
                translate={translate}
              />
            ))
          ) : (
            <DataListEmptyRow colSpan={5}>
              {translate("users.empty")}
            </DataListEmptyRow>
          )}
        </tbody>
      </table>
    </DataListScrollableResults>
  );
}
