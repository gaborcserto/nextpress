import {
  SortableHeader,
  type useTableSort,
} from "@/ui/components/DataList/SortableHeader";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserSortColumn } from "./UsersTable";

type UsersTableHeadProps = {
  sort: ReturnType<typeof useTableSort<UserSortColumn>>;
  translate: AdminTranslate;
};

// Sortable column headers; the trailing column holds row actions and has no sort.
export function UsersTableHead({ sort, translate }: UsersTableHeadProps) {
  return (
    <thead role="rowgroup">
      <tr role="row">
        <SortableHeader column="account" sort={sort}>
          {translate("users.account")}
        </SortableHeader>
        <SortableHeader column="role" sort={sort}>
          {translate("users.role")}
        </SortableHeader>
        <SortableHeader column="verified" sort={sort}>
          {translate("users.verified")}
        </SortableHeader>
        <th role="columnheader" scope="col" className="whitespace-nowrap">
          {translate("users.posts")}
        </th>
        <SortableHeader column="created" sort={sort}>
          {translate("general.createdAt")}
        </SortableHeader>
        <th
          role="columnheader"
          scope="col"
          className="whitespace-nowrap text-right"
        >
          <span className="sr-only">{translate("general.actionsHeading")}</span>
        </th>
      </tr>
    </thead>
  );
}
