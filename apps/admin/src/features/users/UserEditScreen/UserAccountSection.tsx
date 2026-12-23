import RecordId from "@/ui/components/DataList/RecordId";
import { Section } from "@/ui/primitives";

import { OwnProfileEditor } from "./OwnProfileEditor";
import { UserIdentity } from "./UserIdentity";
import { UserRoleForm } from "./UserRoleForm";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { useUserRoleSave } from "./use-user-role-save";
import type { UserRow } from "../UsersScreen/UsersScreen.types";

type UserAccountSectionProps = {
  user: UserRow;
  roles: ReturnType<typeof useUserRoleSave>;
  isSelf: boolean;
  savingProfile: boolean;
  onSavingProfileChange: (saving: boolean) => void;
  onNameSaved: (name: string) => void;
  translate: AdminTranslate;
};

// The account card: identity, record id, the role form, and the name editor for the signed-in user.
export function UserAccountSection({
  user,
  roles,
  isSelf,
  savingProfile,
  onSavingProfileChange,
  onNameSaved,
  translate,
}: UserAccountSectionProps) {
  return (
    <Section
      title={translate("users.account")}
      className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
    >
      <UserIdentity
        user={user}
        currentRole={roles.currentRole}
        translate={translate}
      />
      <RecordId id={user.id} />
      <UserRoleForm
        role={roles.role}
        saving={roles.saving}
        failed={roles.failed}
        saved={roles.saved}
        onChoose={roles.chooseRole}
        onSave={() => void roles.save()}
        translate={translate}
      />
      {isSelf && (
        <OwnProfileEditor
          user={user}
          savingProfile={savingProfile}
          onSavingChange={onSavingProfileChange}
          onNameSaved={onNameSaved}
          translate={translate}
        />
      )}
    </Section>
  );
}
