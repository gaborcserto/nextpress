import { ROLES, type RoleName } from "@/lib/auth/roles";
import { FormGrid12, Field, Section, Select } from "@/ui/primitives";

import type {
  SettingsFormValues,
  SettingsScreenState,
  SettingsText,
} from "./SettingsScreen.types";

type SettingsAccountSectionProps = {
  form: SettingsFormValues;
  setForm: SettingsScreenState["setForm"];
  text: SettingsText;
};

// The role given to people who sign up without an invitation.
export function SettingsAccountSection({
  form,
  setForm,
  text,
}: SettingsAccountSectionProps) {
  return (
    <div
      id="settings-authentication"
      data-slot="account"
      className="admin-settings-slot"
    >
      <Section
        title={text("accountDefaults")}
        desc={text("accountDefaultsDescription")}
        className="admin-settings-account-defaults"
      >
        <FormGrid12>
          <Field
            label={text("defaultRole")}
            htmlFor="default-user-role"
            span={6}
          >
            <Select
              id="default-user-role"
              fullWidth
              value={form.defaultUserRole}
              options={ROLES.map((role) => ({
                value: role,
                label: text(
                  `roles.${role.toLowerCase()}` as
                    | "roles.admin"
                    | "roles.editor"
                    | "roles.author"
                    | "roles.subscriber",
                ),
              }))}
              onChangeAction={(value) =>
                setForm((current) => ({
                  ...current,
                  defaultUserRole: value as RoleName,
                }))
              }
            />
          </Field>
        </FormGrid12>
      </Section>
    </div>
  );
}
