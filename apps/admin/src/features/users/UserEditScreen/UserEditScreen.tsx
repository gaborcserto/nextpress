"use client";

import { useState } from "react";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useSession } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { useUserRoleSave } from "./use-user-role-save";
import { UserAccountSection } from "./UserAccountSection";
import { UserEditActions } from "./UserEditActions";
import { UserEditStatus } from "./UserEditStatus";

import type { UserRow } from "../UsersScreen/UsersScreen.types";

const endpoint = "/api/admin/users";

// One account: its identity and role, plus the profile name when it is the signed-in user.
export function UserEditScreen({ id }: { id: string }) {
  const translate = useTranslations();
  const { data: session } = useSession();
  const [savingProfile, setSavingProfile] = useState(false);
  const { data, error, mutate } = useSWR(endpoint, jsonFetcher<UserRow[]>);
  const user = data?.find((entry) => entry.id === id);
  const roles = useUserRoleSave({ id, user, mutate });

  return (
    <AdminPageLayout
      title={translate("users.editUser")}
      actions={
        <UserEditActions
          canSave={!!user && roles.role !== roles.currentRole}
          saving={roles.saving}
          translate={translate}
        />
      }
    >
      <UserEditStatus
        loaded={!!data}
        loadFailed={!!error}
        found={!!user}
        translate={translate}
      />
      {user && (
        <UserAccountSection
          user={user}
          roles={roles}
          isSelf={session?.user.id === user.id}
          savingProfile={savingProfile}
          onSavingProfileChange={setSavingProfile}
          onNameSaved={(name) => {
            void mutate(
              (users) =>
                users?.map((entry) =>
                  entry.id === id ? { ...entry, name } : entry,
                ),
              {
                revalidate: false,
              },
            );
          }}
          translate={translate}
        />
      )}
    </AdminPageLayout>
  );
}
