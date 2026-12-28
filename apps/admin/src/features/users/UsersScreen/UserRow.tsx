import Link from "next/link";

import { useSession } from "@/lib/auth/auth-client";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { UserAvatar } from "@/ui/components/UserAvatar";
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

// One account: identity with a link to the shared editor, role, verification, author post count, creation date and row actions.
export function UserRow({
  user,
  deleting,
  onEdit,
  onDelete,
  translate,
}: UserRowProps) {
  const { data: session } = useSession();
  const role = (user.roleName ?? "SUBSCRIBER") as RoleName;
  const isCurrent = session?.user.id === user.id;
  const label = user.name ?? user.email ?? translate("users.unnamedAccount");
  const editHref = `/admin/users/${encodeURIComponent(user.id)}/edit`;
  const avatarUrl = user.avatar?.url ?? user.image ?? null;

  return (
    <tr role="row">
      <td role="cell" className="admin-table-identity">
        <span className="flex min-w-0 items-center gap-3">
          <Link
            href={editHref}
            tabIndex={-1}
            aria-hidden="true"
            className="shrink-0"
          >
            <UserAvatar name={label} image={avatarUrl} size="sm" />
          </Link>
          <span className="grid min-w-0 gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <Link href={editHref} className="min-w-0 font-bold">
                <TruncatedText
                  value={user.name ?? translate("users.unnamedAccount")}
                />
              </Link>
              {isCurrent && (
                <Badge className="shrink-0">{translate("users.you")}</Badge>
              )}
            </span>
            <TruncatedText
              className="text-sm text-(--text-muted)"
              value={user.email ?? ""}
            />
          </span>
        </span>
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
        {user.emailVerified ? (
          <Badge data-publication-state="PUBLISHED">
            {translate("users.verified")}
          </Badge>
        ) : (
          <Badge className="admin-badge-muted">
            {translate("users.unverified")}
          </Badge>
        )}
      </td>
      <td role="cell">
        <span className="admin-cell-label" aria-hidden="true">
          {translate("users.posts")}
        </span>
        {/* Published posts only: the same definition and scope as the Posts list filtered to this author. */}
        <Link
          href={`/admin/posts?authorId=${encodeURIComponent(user.id)}&status=PUBLISHED`}
          className="font-medium tabular-nums underline-offset-2 hover:underline"
          aria-label={translate("users.postsCountLabel", {
            count: user.stats.posts,
            name: label,
          })}
        >
          {user.stats.posts}
        </Link>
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
