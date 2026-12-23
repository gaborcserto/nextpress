import { RoleBadge } from "@/ui/components/RoleBadge";
import { UserAvatar } from "@/ui/components/UserAvatar";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserRow } from "../UsersScreen/UsersScreen.types";

type UserIdentityProps = {
  user: UserRow;
  currentRole: RoleName;
  translate: AdminTranslate;
};

// The avatar, name, email and current role of the account being edited.
export function UserIdentity({
  user,
  currentRole,
  translate,
}: UserIdentityProps) {
  return (
    <div className="mb-4 flex items-center gap-3 wrap-anywhere">
      <UserAvatar name={user.name} size="lg" className="shrink-0" />
      <div className="min-w-0 text-sm">
        <p className="font-medium">
          {user.name || user.email || translate("users.unnamedAccount")}
        </p>
        {user.email && <p className="text-(--text-muted)">{user.email}</p>}
        <RoleBadge role={currentRole} />
      </div>
    </div>
  );
}
