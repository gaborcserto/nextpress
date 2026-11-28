"use client";

import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import { useState, type FormEvent, type SyntheticEvent } from "react";
import { FaEdit, FaPlus, FaTrash } from "react-icons/fa";

import { ROLES, roleMessageKeys } from "@/lib/auth/roles";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import {
  DataListEmptyRow,
  DataListLoading,
  DataListScrollableResults,
  DataListSurface,
} from "@/ui/components/DataList";
import {
  MobileSortControl,
  SortableHeader,
  useTableSort,
  sortableTimestamp,
} from "@/ui/components/DataList/SortableHeader";
import { ToolbarSearch } from "@/ui/components/DataList/ToolbarSearch";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { useModalDialog } from "@/ui/hooks/useModalDialog";
import {
  AdminAsyncButton,
  AdminButton,
  ConfirmDialog,
  Alert,
  Field,
  FormGrid12,
  LinkIconButton,
  Input,
  Select,
  useConfirmDialog,
} from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { useUsersScreen } from "./UsersScreen.hooks";

import type { RoleName } from "@/lib/auth/roles";

import type { UserRow } from "./UsersScreen.types";

type ConfirmPayload = { id: string; title: string };

export default function UsersScreen() {
  const translate = useTranslations();

  const {
    users,
    loading,
    error,

    creating,
    createForm,
    setCreateForm,
    createUser,
    createError,
    clearCreateError,

    deletingId,
    deleteUser,
  } = useUsersScreen();

  const sort = useTableSort<"account" | "role" | "verified" | "created">(
    "created",
    "descending",
  );
  const sortedUsers = sort.sortRows(users, {
    account: (user) => user.name ?? null,
    role: (user) => user.roleName ?? "SUBSCRIBER",
    verified: (user) => Number(user.emailVerified),
    created: (user) => sortableTimestamp(user.createdAt),
  });
  const [search, setSearch] = useState("");
  const visibleUsers = sortedUsers.filter((user) =>
    `${user.name ?? ""} ${user.email ?? ""}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  const confirm = useConfirmDialog<ConfirmPayload>();
  const [createOpen, setCreateOpen] = useState(false);
  const createDialogRef = useModalDialog(createOpen);

  function openCreateUser() {
    clearCreateError();
    setCreateOpen(true);
  }

  function closeCreateUser() {
    setCreateOpen(false);
  }

  function cancelCreateDialog(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();

    if (!creating) {
      closeCreateUser();
    }
  }

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (await createUser()) {
      closeCreateUser();
    }
  }

  const askDelete = (u: UserRow) => {
    confirm.show({
      id: u.id,
      title: u.email ?? u.name ?? "this user",
    });
  };

  const confirmDelete = () => {
    void confirm.run(({ id }) => deleteUser(id));
  };

  return (
    <AdminPageLayout
      title={translate("users.title")}
      description={translate("users.description")}
      actions={
        <AdminButton type="button" color="primary" onClick={openCreateUser}>
          <FaPlus aria-hidden="true" />
          {translate("users.add")}
        </AdminButton>
      }
    >
      <Alert status="error" message={error ? translate(error) : null} />
      {loading ? (
        <DataListLoading label={translate("users.title").toLowerCase()} />
      ) : (
        <DataListSurface>
          <form
            className="admin-filter-toolbar admin-list-toolbar"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <ToolbarSearch
              aria-label={translate("users.search")}
              placeholder={translate("users.searchPlaceholder")}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </form>
          <MobileSortControl
            label={translate("general.sortBy")}
            directionLabel={translate("general.changeSortDirection")}
            options={[
              { value: "account", label: translate("users.account") },
              { value: "role", label: translate("users.role") },
              { value: "verified", label: translate("users.verified") },
              { value: "created", label: translate("general.createdAt") },
            ]}
            value={sort.column}
            direction={sort.direction === "ascending" ? "asc" : "desc"}
            onFieldAction={(column) =>
              sort.toggle(column as typeof sort.column)
            }
            onDirectionAction={() => sort.toggle(sort.column)}
          />
          <DataListScrollableResults>
            <table
              className="table admin-responsive-table admin-bounded-table w-full"
              role="table"
              aria-label={translate("users.all")}
            >
              <thead role="rowgroup">
                <tr role="row">
                  <SortableHeader column="account" sort={sort}>
                    {translate("users.account")}
                  </SortableHeader>
                  <SortableHeader column="role" sort={sort}>
                    {translate("users.role")}
                  </SortableHeader>
                  <SortableHeader column="verified" sort={sort}>
                    {translate("users.verified")}
                  </SortableHeader>
                  <SortableHeader column="created" sort={sort}>
                    {translate("general.createdAt")}
                  </SortableHeader>
                  <th
                    role="columnheader"
                    scope="col"
                    className="whitespace-nowrap text-right"
                  >
                    {translate("general.actionsHeading")}
                  </th>
                </tr>
              </thead>

              <tbody role="rowgroup">
                {visibleUsers.length ? (
                  visibleUsers.map((u) => {
                    const role = (u.roleName ?? "SUBSCRIBER") as RoleName;

                    return (
                      <tr key={u.id} role="row">
                        <td role="cell" className="admin-table-identity">
                          <TruncatedText
                            className="font-bold"
                            value={u.name ?? translate("users.unnamedAccount")}
                          />
                          <TruncatedText
                            className="text-sm text-(--text-muted)"
                            value={u.email ?? ""}
                          />
                        </td>

                        <td role="cell">
                          <span className="admin-cell-label" aria-hidden="true">
                            {translate("users.role")}
                          </span>
                          <RoleBadge role={role} />
                        </td>

                        <td role="cell">
                          <span className="admin-cell-label" aria-hidden="true">
                            {translate("users.verified")}
                          </span>
                          <Badge
                            className={
                              u.emailVerified ? undefined : "admin-badge-muted"
                            }
                          >
                            {u.emailVerified
                              ? translate("users.verified")
                              : translate("users.unverified")}
                          </Badge>
                        </td>

                        <td role="cell">
                          <span className="admin-cell-label" aria-hidden="true">
                            {translate("general.createdAt")}
                          </span>
                          <AdminTimestamp value={u.createdAt} />
                        </td>

                        <td
                          role="cell"
                          className="admin-table-actions text-right"
                        >
                          <div className="flex flex-wrap justify-end gap-2">
                            <LinkIconButton
                              href={`/admin/users/${encodeURIComponent(u.id)}/edit`}
                              icon={FaEdit}
                              size="sm"
                              variant="ghost"
                              aria-label={translate("users.editNamed", {
                                name:
                                  u.name ??
                                  u.email ??
                                  translate("users.unnamed"),
                              })}
                              title={translate("users.editNamed", {
                                name:
                                  u.name ??
                                  u.email ??
                                  translate("users.unnamed"),
                              })}
                            >
                              {translate("general.actions.edit")}
                            </LinkIconButton>
                            <AdminAsyncButton
                              type="button"
                              icon={FaTrash}
                              size="sm"
                              color="error"
                              variant="ghost"
                              loading={deletingId === u.id}
                              disabled={Boolean(deletingId)}
                              aria-label={translate("users.delete")}
                              title={translate("users.delete")}
                              onClick={() => askDelete(u)}
                            >
                              {translate("general.actions.delete")}
                            </AdminAsyncButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <DataListEmptyRow colSpan={5}>
                    {translate("users.empty")}
                  </DataListEmptyRow>
                )}
              </tbody>
            </table>
          </DataListScrollableResults>
        </DataListSurface>
      )}
      <dialog
        ref={createDialogRef}
        className="admin-dialog"
        aria-labelledby="create-user-title"
        onCancel={cancelCreateDialog}
      >
        <h2 id="create-user-title" className="mb-4 text-lg font-semibold">
          {translate("users.create")}
        </h2>
        <form onSubmit={(event) => void submitUser(event)}>
          <fieldset disabled={creating}>
            <FormGrid12>
              <Field
                label={translate("general.fields.email")}
                htmlFor="create-user-email"
                span={12}
              >
                <Input
                  id="create-user-email"
                  fullWidth
                  type="email"
                  required
                  maxLength={320}
                  value={createForm.email}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                />
              </Field>

              <Field
                label={translate("general.fields.name")}
                htmlFor="create-user-name"
                span={12}
              >
                <Input
                  id="create-user-name"
                  fullWidth
                  maxLength={200}
                  value={createForm.name}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                />
              </Field>

              <Field
                label={translate("users.role")}
                htmlFor="create-user-role"
                span={12}
              >
                <Select
                  id="create-user-role"
                  fullWidth
                  value={createForm.role}
                  options={ROLES.map((role) => ({
                    value: role,
                    label: translate(roleMessageKeys[role]),
                  }))}
                  onChangeAction={(value) =>
                    setCreateForm((current) => ({
                      ...current,
                      role: value as RoleName,
                    }))
                  }
                />
              </Field>

              <Field
                label={translate("users.optionalPassword")}
                htmlFor="create-user-password"
                hint={translate("users.passwordHint")}
                span={12}
              >
                <Input
                  id="create-user-password"
                  type="password"
                  fullWidth
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  value={createForm.password}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      password: event.target.value,
                    }))
                  }
                />
              </Field>
            </FormGrid12>

            <Alert
              status="error"
              message={createError ? translate(createError) : null}
            />

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <AdminButton
                type="button"
                variant="ghost"
                onClick={closeCreateUser}
              >
                {translate("general.actions.cancel")}
              </AdminButton>
              <AdminAsyncButton
                type="submit"
                color="primary"
                loading={creating}
                disabled={creating}
                icon={FaPlus}
              >
                {translate("users.create")}
              </AdminAsyncButton>
            </div>
          </fieldset>
        </form>
      </dialog>

      <ConfirmDialog
        open={confirm.open}
        error={confirm.error}
        title={translate("users.deleteTitle")}
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={confirm.pending}
        onCancelAction={confirm.hide}
        onConfirmAction={confirmDelete}
      >
        {confirm.payload ? (
          <p>
            {translate("users.deleteNamed", { name: confirm.payload.title })}
          </p>
        ) : null}
      </ConfirmDialog>
    </AdminPageLayout>
  );
}
