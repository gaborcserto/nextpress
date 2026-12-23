import { useRef, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import type { RoleName } from "@/lib/auth/roles";

import type { UserDirectory } from "./use-user-directory";
import type { UserRow } from "./UsersScreen.types";

type RoleEditOptions = Pick<UserDirectory, "setUsers" | "setError" | "reload">;

// Role changes apply optimistically to the list; a failed save reloads the list instead.
export function useUserRoleEdit({
  setUsers,
  setError,
  reload,
}: RoleEditOptions) {
  const translate = useTranslations();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<RoleName>("SUBSCRIBER");
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const savingRoleRef = useRef<string | null>(null);

  const startEdit = (user: UserRow) => {
    setEditingId(user.id);
    setEditingRole((user.roleName ?? "SUBSCRIBER") as RoleName);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setSavingRoleId(null);
  };

  const saveRole = async (userId: string) => {
    if (savingRoleRef.current) {
      return;
    }

    savingRoleRef.current = userId;
    setSavingRoleId(userId);
    setError(null);
    setUsers((previous) =>
      previous.map((user) =>
        user.id === userId ? { ...user, roleName: editingRole } : user,
      ),
    );

    try {
      await jsonFetcher(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: editingRole }),
      });

      setEditingId(null);
      showToast(translate("users.roleUpdated"), "success");
    } catch (caught) {
      const message = apiErrorMessageKey(caught, "users.updateRoleError");
      await reload();
      setError(message);
    } finally {
      savingRoleRef.current = null;
      setSavingRoleId(null);
    }
  };

  return {
    editingId,
    editingRole,
    setEditingRole,
    savingRoleId,
    startEdit,
    cancelEdit,
    saveRole,
  };
}
