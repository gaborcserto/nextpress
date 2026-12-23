import { useRef, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import { useDefaultUserRole } from "./use-default-user-role";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { UserDirectory } from "./use-user-directory";
import type { CreateUserValues } from "./UsersScreen.types";

type CreateOptions = Pick<UserDirectory, "setError"> & {
  reload: UserDirectory["reload"];
};

const emptyCreateForm = (role: RoleName): CreateUserValues => ({
  email: "",
  name: "",
  role,
  password: "",
});

async function postNewUser(values: CreateUserValues) {
  await jsonFetcher("/api/admin/users/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: values.email,
      name: values.name || null,
      role: values.role,
      password: values.password || undefined,
    }),
  });
}

// The create form. The site's default role pre-selects the role, and a new form resets to it.
export function useUserCreate({ reload, setError }: CreateOptions) {
  const translate = useTranslations();
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [createError, setCreateError] = useState<AdminMessageKey | null>(null);
  const [createForm, setCreateForm] = useState<CreateUserValues>(
    emptyCreateForm("SUBSCRIBER"),
  );
  const defaultRole = useDefaultUserRole({
    setError,
    onLoaded: (role) => setCreateForm((current) => ({ ...current, role })),
  });

  const createUser = async () => {
    if (creatingRef.current) {
      return false;
    }

    creatingRef.current = true;
    setCreating(true);
    setCreateError(null);

    try {
      await postNewUser(createForm);
      setCreateForm(emptyCreateForm(defaultRole));
      await reload();
      showToast(translate("users.created"), "success");

      return true;
    } catch (caught) {
      setCreateError(apiErrorMessageKey(caught, "users.createError"));

      return false;
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  return {
    creating,
    createForm,
    setCreateForm,
    createUser,
    createError,
    clearCreateError: () => setCreateError(null),
  };
}
