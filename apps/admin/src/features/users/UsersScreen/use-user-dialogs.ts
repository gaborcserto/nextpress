import { useState, type FormEvent } from "react";

import { useConfirmDialog } from "@/ui/primitives";

import type { UserRow } from "./UsersScreen.types";

type ConfirmPayload = { id: string; title: string };

type UserDialogOptions = {
  createUser: () => Promise<boolean>;
  clearCreateError: () => void;
  deleteUser: (id: string) => Promise<void>;
};

// The create dialog closes only after the server accepts the user; deletion is always
// confirmed first and names the account it will remove.
export function useUserDialogs({
  createUser,
  clearCreateError,
  deleteUser,
}: UserDialogOptions) {
  const confirm = useConfirmDialog<ConfirmPayload>();
  const [createOpen, setCreateOpen] = useState(false);

  function openCreateUser() {
    clearCreateError();
    setCreateOpen(true);
  }

  function closeCreateUser() {
    setCreateOpen(false);
  }

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (await createUser()) {
      closeCreateUser();
    }
  }

  return {
    confirm,
    createOpen,
    openCreateUser,
    closeCreateUser,
    submitUser,
    askDelete: (user: UserRow) =>
      confirm.show({
        id: user.id,
        title: user.email ?? user.name ?? "this user",
      }),
    confirmDelete: () => void confirm.run(({ id }) => deleteUser(id)),
  };
}
