import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { Badge } from "@/ui/primitives/Badge";

import { UserRowActions } from "./UserRowActions";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserRow as UserRecord } from "./UsersScreen.types";

type UserRowProps = {
  user: UserRecord;
  deleting: boolean;
  onEdit: (id: string) => void;
  onDelete: (user: UserRecord) => void;
  translate: AdminTranslate;
};

// One account: identity, role, verification, creation date and row actions.
export function UserRow({
  user,
  deleting,
  onEdit,
  onDelete,
  translate,
}: UserRowProps) {
  const role = (user.roleName ?? "SUBSCRIBER") as RoleName;

  return (
    <tr role="row">
      <td role="cell" className="admin-table-identity">
        <TruncatedText
          className="font-bold"
          value={user.name ?? translate("users.unnamedAccount")}
        />
        <TruncatedText
          className="text-sm text-(--text-muted)"
          value={user.email ?? ""}
        />
      </td>
      <td role="cell">
        <span className="admin-cell-label" aria-hidden="true">
          {translate("users.role")}
        </span>
        <RoleBadge role={role} />
      </td>
      <td role="cell">
        <span className="admin-cell-label" aria-hidden="true">
          {translate("users.verified")}
        </span>
        <Badge className={user.emailVerified ? undefined : "admin-badge-muted"}>
          {user.emailVerified
            ? translate("users.verified")
            : translate("users.unverified")}
        </Badge>
      </td>
      <td role="cell">
        <span className="admin-cell-label" aria-hidden="true">
          {translate("general.createdAt")}
        </span>
        <AdminTimestamp value={user.createdAt} />
      </td>
      <td role="cell" className="admin-table-actions text-right">
        <UserRowActions
          user={user}
          deleting={deleting}
          onEdit={onEdit}
          onDelete={onDelete}
          translate={translate}
        />
      </td>
    </tr>
  );
}
