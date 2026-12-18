"use client";

import { useState } from "react";
import useSWR from "swr";

import { DisplayNameForm } from "@/features/profile/DisplayNameForm";
import { jsonFetcher } from "@/lib/api";
import { useSession } from "@/lib/auth/auth-client";
import { ROLES, roleMessageKeys } from "@/lib/auth/roles";
import { useTranslations } from "@/lib/i18n/use-translations";
import RecordId from "@/ui/components/DataList/RecordId";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { UserAvatar } from "@/ui/components/UserAvatar";
import {
  AdminAsyncButton,
  Alert,
  LinkButton,
  Section,
  Select,
} from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import type { RoleName } from "@/lib/auth/roles";

import type { UserRow } from "../UsersScreen/UsersScreen.types";

const endpoint = "/api/admin/users";

export function UserEditScreen({ id }: { id: string }) {
  const translate = useTranslations();

  const { data: session } = useSession();
  const [savingProfile, setSavingProfile] = useState(false);
  const { data, error, mutate } = useSWR(endpoint, jsonFetcher<UserRow[]>);
  const user = data?.find((entry) => entry.id === id);
  const [pendingRole, setPendingRole] = useState<RoleName | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const currentRole = user?.roleName ?? "SUBSCRIBER";
  const role = pendingRole ?? currentRole;

  async function save() {
    if (!user || saving || role === currentRole) {
      return;
    }

    setSaving(true);
    setFailed(false);
    setSaved(false);

    try {
      await jsonFetcher(`${endpoint}/${encodeURIComponent(id)}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      await mutate(
        (users) =>
          users?.map((entry) =>
            entry.id === id ? { ...entry, roleName: role } : entry,
          ),
        { revalidate: false },
      );
      setPendingRole(null);
      setSaved(true);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminPageLayout
      title={translate("users.editUser")}
      actions={
        <>
          <LinkButton href="/admin/users" variant="ghost">
            {translate("users.backToUsers")}
          </LinkButton>
          <AdminAsyncButton
            type="submit"
            form="edit-user"
            color="primary"
            loading={saving}
            disabled={!user || role === currentRole || saving}
          >
            {translate("general.actions.save")}
          </AdminAsyncButton>
        </>
      }
    >
      {error && (
        <Alert status="error" message={translate("users.accountLoadError")} />
      )}
      {!data && !error && <p role="status">{translate("users.loading")}</p>}
      {data && !user && (
        <p role="alert">{translate("users.accountNotFound")}</p>
      )}
      {user && (
        <Section
          title={translate("users.account")}
          className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
        >
          <div className="mb-4 flex items-center gap-3 wrap-anywhere">
            <UserAvatar name={user.name} size="lg" className="shrink-0" />
            <div className="min-w-0 text-sm">
              <p className="font-medium">
                {user.name || user.email || translate("users.unnamedAccount")}
              </p>
              {user.email && (
                <p className="text-(--text-muted)">{user.email}</p>
              )}
              <RoleBadge role={currentRole} />
            </div>
          </div>
          <RecordId id={user.id} />
          <form
            id="edit-user"
            className="mt-4 grid max-w-sm gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Select
              label={translate("users.role")}
              value={role}
              options={ROLES.map((role) => ({
                value: role,
                label: translate(roleMessageKeys[role]),
              }))}
              disabled={saving}
              onChangeAction={(value) => {
                setPendingRole(ROLES.find((role) => role === value) ?? null);
                setSaved(false);
              }}
            />
            {failed && (
              <Alert
                status="error"
                message={translate("users.roleSaveError")}
              />
            )}
            {saved && <p role="status">{translate("users.roleSaved")}</p>}
          </form>
          {session?.user.id === user.id && (
            <div className="mt-4 grid justify-items-start gap-2">
              <DisplayNameForm
                key={id}
                initialName={user.name ?? ""}
                onSavingChangeAction={setSavingProfile}
                onSavedAction={(name) => {
                  void mutate(
                    (users) =>
                      users?.map((entry) =>
                        entry.id === id ? { ...entry, name } : entry,
                      ),
                    { revalidate: false },
                  );
                }}
              />
              <AdminAsyncButton
                type="submit"
                form="admin-profile-form"
                variant="outline"
                loading={savingProfile}
              >
                {translate("users.saveDisplayName")}
              </AdminAsyncButton>
            </div>
          )}
        </Section>
      )}
    </AdminPageLayout>
  );
}
