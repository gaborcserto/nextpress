"use client";

import { FaSave } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminAsyncButton, Alert, LinkButton } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell";

import { AccountDetails } from "./AccountDetails";
import { AccountRoleSection } from "./AccountRoleSection";
import { PersonalInformation } from "./PersonalInformation";
import { PreferencesSection } from "./PreferencesSection";
import { ProfileBanner } from "./ProfileBanner";
import { RecentPosts } from "./RecentPosts";
import { SecurityPanel } from "./SecurityPanel";
import { useProfileSave } from "./use-profile-save";

import type { Profile } from "@nextpress/shared/api-contracts";

type UserProfileEditorProps = {
  title: string;
  /** "self" is the signed-in account; "managed" is another account edited by an administrator. */
  mode: "self" | "managed";
  initial: Profile;
  profileEndpoint: string;
  /** Null where the viewer may not change roles (the personal profile route). */
  roleEndpoint: string | null;
  /** Content counts, recent posts and the Media Library need a content role. */
  canViewContent: boolean;
  backHref?: string;
  onSaved: () => void;
};

// One editor for the signed-in user's profile and for an administrator's view of another account.
// The single Save lives in the shared action header and submits the form by id; the form holds only the
// fields that Save persists, so Preferences and Security keep their own controls.
export function UserProfileEditor({
  title,
  mode,
  initial,
  profileEndpoint,
  roleEndpoint,
  canViewContent,
  backHref,
  onSaved,
}: UserProfileEditorProps) {
  const translate = useTranslations();
  const profile = useProfileSave({
    initial,
    profileEndpoint,
    roleEndpoint,
    onSaved,
  });
  const { saved } = profile;
  const isSelf = mode === "self";

  return (
    <AdminPageLayout
      title={title}
      workspace="focused"
      description={isSelf ? undefined : translate("users.editDescription")}
      actions={
        <>
          {backHref && (
            <LinkButton href={backHref} variant="ghost">
              {translate("users.backToUsers")}
            </LinkButton>
          )}
          <AdminAsyncButton
            type="submit"
            form="admin-profile-form"
            color="primary"
            loading={profile.saving}
            disabled={!profile.canSave}
            icon={FaSave}
          >
            {translate("general.actions.save")}
          </AdminAsyncButton>
        </>
      }
    >
      <div className="grid gap-6">
        <ProfileBanner
          profile={saved}
          role={profile.savedRole}
          avatar={profile.draft.avatar}
          canChooseAvatar={canViewContent}
          canViewContent={canViewContent}
          disabled={profile.saving}
          onChooseAvatar={(avatar) => profile.chooseAvatar(avatar)}
          translate={translate}
        />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
          <div className="grid gap-6">
            <AccountDetails profile={saved} translate={translate} />
            {canViewContent && (
              <RecentPosts authorId={saved.id} translate={translate} />
            )}
          </div>

          <div className="grid gap-6">
            <form
              id="admin-profile-form"
              className="grid gap-6"
              onSubmit={(event) => void profile.save(event)}
            >
              <PersonalInformation
                draft={profile.draft}
                email={saved.email}
                disabled={profile.saving}
                invalidField={profile.invalidField}
                onChange={(key, value) => profile.update(key, value)}
                translate={translate}
              />
              {roleEndpoint && (
                <AccountRoleSection
                  role={profile.draft.role}
                  disabled={profile.saving}
                  onChoose={profile.chooseRole}
                  translate={translate}
                />
              )}
              {profile.failures.profile && (
                <Alert
                  status="error"
                  message={translate("profile.saveError")}
                />
              )}
              {profile.failures.role && (
                <Alert
                  status="error"
                  message={translate("users.roleSaveError")}
                />
              )}
              {profile.outcome === "partial" && (
                <p
                  role="status"
                  className="text-sm text-(--status-warning-text)"
                >
                  {translate("profile.partialSave")}
                </p>
              )}
              {profile.outcome === "saved" && (
                <p
                  role="status"
                  className="text-sm text-(--status-success-text)"
                >
                  {translate("profile.changesSaved")}
                </p>
              )}
            </form>

            {isSelf && (
              <>
                <PreferencesSection translate={translate} />
                <SecurityPanel translate={translate} />
              </>
            )}
          </div>
        </div>
      </div>
    </AdminPageLayout>
  );
}
