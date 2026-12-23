import { useRef, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import type { UserDirectory } from "./use-user-directory";

type DeleteOptions = Pick<UserDirectory, "setUsers" | "setError">;

// One deletion at a time; the list drops the account only after the server confirms.
export function useUserDelete({ setUsers, setError }: DeleteOptions) {
  const translate = useTranslations();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef<string | null>(null);

  const deleteUser = async (userId: string) => {
    if (deletingRef.current) {
      return;
    }

    deletingRef.current = userId;
    setDeletingId(userId);
    setError(null);

    try {
      await jsonFetcher(`/api/admin/users/${userId}`, { method: "DELETE" });
      setUsers((previous) => previous.filter((user) => user.id !== userId));
      showToast(translate("users.deleted"), "success");
    } catch (error) {
      throw new Error(
        translate(apiErrorMessageKey(error, "users.deleteError")),
      );
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  };

  return { deletingId, deleteUser };
}
