"use client";

import { useRouter } from "next/navigation";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { CreateUserDialog } from "./CreateUserDialog";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { useUserDialogs } from "./use-user-dialogs";
import { useUserTable } from "./use-user-table";
import { UsersListSurface } from "./UsersListSurface";
import { UsersPageActions } from "./UsersPageActions";
import { useUsersScreen } from "./UsersScreen.hooks";

// The account directory: search, filter and sort the loaded users, and manage them.
export default function UsersScreen() {
  const translate = useTranslations();
  const router = useRouter();
  const screen = useUsersScreen();
  const table = useUserTable(screen.users);
  const dialogs = useUserDialogs({
    createUser: screen.createUser,
    clearCreateError: screen.clearCreateError,
    deleteUser: screen.deleteUser,
  });

  return (
    <AdminPageLayout
      title={translate("users.title")}
      actions={
        <UsersPageActions
          showTotal={!screen.loading && !screen.error}
          total={screen.users.length}
          onAdd={dialogs.openCreateUser}
          translate={translate}
        />
      }
    >
      <Alert
        status="error"
        message={screen.error ? translate(screen.error) : null}
      />
      <UsersListSurface
        loading={screen.loading}
        filters={table.filters}
        sort={table.sort}
        deletingId={screen.deletingId}
        onEdit={(id) =>
          router.push(`/admin/users/${encodeURIComponent(id)}/edit`)
        }
        onDelete={dialogs.askDelete}
        translate={translate}
      />
      <CreateUserDialog
        open={dialogs.createOpen}
        creating={screen.creating}
        values={screen.createForm}
        setValues={screen.setCreateForm}
        error={screen.createError}
        onClose={dialogs.closeCreateUser}
        onSubmit={(event) => void dialogs.submitUser(event)}
        translate={translate}
      />
      <DeleteUserDialog
        confirm={dialogs.confirm}
        onConfirm={dialogs.confirmDelete}
        translate={translate}
      />
    </AdminPageLayout>
  );
}
