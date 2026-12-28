"use client";

import { useRouter } from "next/navigation";
import useSWR from "swr";

import {
  canOpenContent,
  UserProfileEditor,
} from "@/features/profile/UserProfileEditor";
import { ApiRequestError, jsonFetcher } from "@/lib/api";
import { useSession } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { UserEditStatus } from "./UserEditStatus";

import type { Profile } from "@nextpress/shared/api-contracts";

// An administrator's view of an account. Another account gets the account-management view (its role and
// personal details). The signed-in user's own row opens the same editor as My profile, and keeps the role
// control that an administrator already had here; the server still enforces the last-administrator rule.
export function UserEditScreen({ id }: { id: string }) {
  const translate = useTranslations();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const isSelf = session?.user.id === id;
  const encodedId = encodeURIComponent(id);
  const profileEndpoint = isSelf
    ? "/api/profile"
    : `/api/admin/users/${encodedId}/profile`;

  const { data, error } = useSWR(
    isPending || !session ? null : profileEndpoint,
    jsonFetcher<Profile>,
  );

  if (!data) {
    const notFound = error instanceof ApiRequestError && error.status === 404;

    return (
      <AdminPageLayout title={translate("users.editUser")} workspace="focused">
        {notFound ? (
          <UserEditStatus
            loaded
            found={false}
            loadFailed={false}
            translate={translate}
          />
        ) : (
          <UserEditStatus
            loaded={!!error}
            loadFailed={!!error}
            found
            translate={translate}
          />
        )}
      </AdminPageLayout>
    );
  }

  return (
    <UserProfileEditor
      key={data.id}
      title={isSelf ? translate("profile.title") : translate("users.editUser")}
      mode={isSelf ? "self" : "managed"}
      initial={data}
      profileEndpoint={profileEndpoint}
      roleEndpoint={`/api/admin/users/${encodedId}/role`}
      canViewContent={canOpenContent(data.role) || !isSelf}
      backHref="/admin/users"
      onSaved={() => router.refresh()}
    />
  );
}
