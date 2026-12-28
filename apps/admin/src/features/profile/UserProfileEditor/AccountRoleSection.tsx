import { ROLES, roleMessageKeys, type RoleName } from "@/lib/auth/roles";
import { Section, Select } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

type AccountRoleSectionProps = {
  role: RoleName;
  disabled: boolean;
  onChoose: (value: string) => void;
  translate: AdminTranslate;
};

// Shown only where the server allows a role change: an administrator's account-management view.
export function AccountRoleSection({
  role,
  disabled,
  onChoose,
  translate,
}: AccountRoleSectionProps) {
  return (
    <Section
      title={translate("users.account")}
      desc={translate("users.roleHint")}
      className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
    >
      <div className="grid gap-4">
        <Select
          label={translate("users.role")}
          fullWidth
          value={role}
          options={ROLES.map((candidate) => ({
            value: candidate,
            label: translate(roleMessageKeys[candidate]),
          }))}
          disabled={disabled}
          onChangeAction={onChoose}
        />
      </div>
    </Section>
  );
}
