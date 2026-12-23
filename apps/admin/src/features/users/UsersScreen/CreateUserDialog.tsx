import { FaPlus } from "react-icons/fa";

import { AdminAsyncButton, AdminButton, Alert } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";

import { CreateUserFields } from "./CreateUserFields";

import type { FormEvent } from "react";

import type { AdminTranslate, AdminMessageKey } from "@/lib/i18n/messages";

import type { CreateUserValues } from "./UsersScreen.types";

type CreateUserDialogProps = {
  open: boolean;
  creating: boolean;
  values: CreateUserValues;
  setValues: (update: (current: CreateUserValues) => CreateUserValues) => void;
  error: AdminMessageKey | null;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  translate: AdminTranslate;
};

// Creates an account; the dialog closes only when the server accepts the new user.
export function CreateUserDialog({
  open,
  creating,
  values,
  setValues,
  error,
  onClose,
  onSubmit,
  translate,
}: CreateUserDialogProps) {
  return (
    <AdminFormDialog
      open={open}
      title={translate("users.create")}
      pending={creating}
      onClose={onClose}
    >
      <form onSubmit={onSubmit}>
        <fieldset disabled={creating}>
          <CreateUserFields
            values={values}
            setValues={setValues}
            translate={translate}
          />
          <Alert status="error" message={error ? translate(error) : null} />
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <AdminButton type="button" variant="ghost" onClick={onClose}>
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
    </AdminFormDialog>
  );
}
