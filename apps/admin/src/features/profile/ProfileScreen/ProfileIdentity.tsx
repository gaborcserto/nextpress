import { UserAvatar } from "@/ui/components";

import type { useSession } from "@/lib/auth/auth-client";
import type { AdminTranslate } from "@/lib/i18n/messages";

type SessionUser = NonNullable<
  NonNullable<ReturnType<typeof useSession>["data"]>["user"]
>;

// The avatar, name and email of the signed-in account.
export function ProfileIdentity({
  user,
  translate,
}: {
  user: SessionUser;
  translate: AdminTranslate;
}) {
  return (
    <div className="flex items-center gap-3 wrap-anywhere">
      <UserAvatar
        name={user.name}
        image={user.image}
        size="lg"
        className="shrink-0"
      />
      <dl className="min-w-0 text-sm">
        <dt className="sr-only">{translate("profile.displayName")}</dt>
        <dd className="font-medium">{user.name || user.email}</dd>
        <dt className="text-(--text-muted)">
          {translate("general.fields.email")}
        </dt>
        <dd className="font-medium">{user.email}</dd>
      </dl>
    </div>
  );
}
