import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";

import { ROLES, roleMessageKeys, type RoleName } from "@/lib/auth/roles";
import { Field, FormGrid12, Input, Select } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { CreateUserValues } from "./UsersScreen.types";

type CreateUserFieldsProps = {
  values: CreateUserValues;
  setValues: (update: (current: CreateUserValues) => CreateUserValues) => void;
  translate: AdminTranslate;
};

// The account being created: contact details, initial role, and an optional password.
export function CreateUserFields(props: CreateUserFieldsProps) {
  return (
    <FormGrid12>
      <CreateUserIdentityFields {...props} />
      <CreateUserAccessFields {...props} />
    </FormGrid12>
  );
}

function CreateUserIdentityFields({
  values,
  setValues,
  translate,
}: CreateUserFieldsProps) {
  const update = (patch: Partial<CreateUserValues>) =>
    setValues((current) => ({ ...current, ...patch }));

  return (
    <>
      <Field
        label={translate("general.fields.email")}
        htmlFor="create-user-email"
        span={12}
      >
        <Input
          id="create-user-email"
          autoFocus
          fullWidth
          type="email"
          required
          maxLength={320}
          value={values.email}
          onChange={(event) => update({ email: event.target.value })}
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
          value={values.name}
          onChange={(event) => update({ name: event.target.value })}
        />
      </Field>
    </>
  );
}

function CreateUserAccessFields({
  values,
  setValues,
  translate,
}: CreateUserFieldsProps) {
  const update = (patch: Partial<CreateUserValues>) =>
    setValues((current) => ({ ...current, ...patch }));

  return (
    <>
      <Field
        label={translate("users.role")}
        htmlFor="create-user-role"
        span={6}
      >
        <Select
          id="create-user-role"
          fullWidth
          value={values.role}
          options={ROLES.map((role) => ({
            value: role,
            label: translate(roleMessageKeys[role]),
          }))}
          onChangeAction={(value) => update({ role: value as RoleName })}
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
          value={values.password}
          onChange={(event) => update({ password: event.target.value })}
        />
      </Field>
    </>
  );
}
