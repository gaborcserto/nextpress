"use client";

import { useState } from "react";
import { FaSave } from "react-icons/fa";

import { useSession } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { UserAvatar } from "@/ui/components";
import { AdminAsyncButton, Alert, Box, Section } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell";

import { DisplayNameForm } from "../DisplayNameForm";

export default function ProfileScreen() {
  const translate = useTranslations();

  const { data, isPending } = useSession();
  const [saving, setSaving] = useState(false);

  if (isPending) {
    return (
      <Box bare>
        <div
          className="p-6 animate-pulse space-y-3"
          role="status"
          aria-label={translate("profile.loading")}
        >
          <div className="h-8 w-2/3 bg-(--surface-recessed) rounded" />
          <div className="h-40 bg-(--surface-recessed) rounded" />
        </div>
      </Box>
    );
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
            <div className="flex items-center gap-3 wrap-anywhere">
              <UserAvatar
                name={user.name}
                image={user.image}
                size="lg"
                className="shrink-0"
              />
              <dl className="min-w-0 text-sm">
                <dt className="sr-only">{translate("profile.displayName")}</dt>
                <dd className="font-medium">{user.name || user.email}</dd>
                <dt className="text-(--text-muted)">
                  {translate("general.fields.email")}
                </dt>
                <dd className="font-medium">{user.email}</dd>
              </dl>
            </div>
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
