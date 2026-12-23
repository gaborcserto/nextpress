import {
  sortableTimestamp,
  useTableSort,
} from "@/ui/components/DataList/SortableHeader";

import { useUserFilters } from "./use-user-filters";

import type { UserRow } from "./UsersScreen.types";
import type { UserSortColumn } from "./UsersTable";

// Sorting runs first, then the search and filters over the sorted rows.
export function useUserTable(users: UserRow[]) {
  const sort = useTableSort<UserSortColumn>("created", "descending");
  const sortedUsers = sort.sortRows(users, {
    account: (user) => user.name ?? null,
    role: (user) => user.roleName ?? "SUBSCRIBER",
    verified: (user) => Number(user.emailVerified),
    created: (user) => sortableTimestamp(user.createdAt),
  });
  const filters = useUserFilters(sortedUsers);

  return { sort, sortedUsers, filters };
}
