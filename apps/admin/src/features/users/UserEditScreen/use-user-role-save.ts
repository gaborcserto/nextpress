import { useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { ROLES, type RoleName } from "@/lib/auth/roles";

import type { UserRow } from "../UsersScreen/UsersScreen.types";

const endpoint = "/api/admin/users";

type RoleSaveOptions = {
  id: string;
  user: UserRow | undefined;
  mutate: (
    update: (users: UserRow[] | undefined) => UserRow[] | undefined,
    options: { revalidate: boolean },
  ) => Promise<unknown>;
};

// The role is a pending choice until saved; the cached account updates only after the server accepts it.
export function useUserRoleSave({ id, user, mutate }: RoleSaveOptions) {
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

  function chooseRole(value: string) {
    setPendingRole(ROLES.find((candidate) => candidate === value) ?? null);
    setSaved(false);
  }

  return { role, currentRole, saving, failed, saved, save, chooseRole };
}
