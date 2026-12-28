"use client";

import { useRouter } from "next/navigation";
import useSWR from "swr";

import {
  canOpenContent,
  UserProfileEditor,
} from "@/features/profile/UserProfileEditor";
import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell";

import { ProfileSkeleton } from "./ProfileSkeleton";

import type { Profile } from "@nextpress/shared/api-contracts";

// The signed-in user's own profile. It never offers a role control, and it needs no access to the Users list.
export default function ProfileScreen() {
  const translate = useTranslations();
  const router = useRouter();
  const { data, error } = useSWR("/api/profile", jsonFetcher<Profile>);

  if (!data) {
    if (error) {
      return (
        <AdminPageLayout
          title={translate("general.navigation.profile")}
          workspace="focused"
        >
          <Alert status="error" message={translate("profile.loadError")} />
        </AdminPageLayout>
      );
    }

    return <ProfileSkeleton translate={translate} />;
  }

  return (
    <UserProfileEditor
      key={data.id}
      title={translate("profile.title")}
      mode="self"
      initial={data}
      profileEndpoint="/api/profile"
      roleEndpoint={null}
      canViewContent={canOpenContent(data.role)}
      // The header identity comes from the server layout, so refresh it after a save.
      onSaved={() => router.refresh()}
    />
  );
}
