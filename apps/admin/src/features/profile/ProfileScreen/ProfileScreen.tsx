"use client";

import { useState } from "react";
import { FaSave } from "react-icons/fa";

import { useSession } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminAsyncButton, Alert, Section } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell";

import { DisplayNameForm } from "../DisplayNameForm";
import { ProfileIdentity } from "./ProfileIdentity";
import { ProfileSkeleton } from "./ProfileSkeleton";

// The signed-in user's own account: identity and display name.
export default function ProfileScreen() {
  const translate = useTranslations();
  const { data, isPending } = useSession();
  const [saving, setSaving] = useState(false);

  if (isPending) {
    return <ProfileSkeleton translate={translate} />;
  }

  const user = data?.user;

  return (
    <AdminPageLayout
      title={translate("general.navigation.profile")}
      workspace="focused"
      description={translate("profile.description")}
      actions={
        user ? (
          <AdminAsyncButton
            type="submit"
            form="admin-profile-form"
            color="primary"
            loading={saving}
            icon={FaSave}
          >
            {translate("profile.save")}
          </AdminAsyncButton>
        ) : undefined
      }
    >
      <Section
        title={translate("users.account")}
        desc={translate("profile.updateHint")}
        className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
      >
        {user ? (
          <div className="flex flex-wrap items-start gap-6">
            <ProfileIdentity user={user} translate={translate} />
            <DisplayNameForm
              key={user.id}
              initialName={user.name ?? ""}
              onSavingChangeAction={setSaving}
            />
          </div>
        ) : (
          <Alert status="error" message={translate("profile.loadError")} />
        )}
      </Section>
    </AdminPageLayout>
  );
}
