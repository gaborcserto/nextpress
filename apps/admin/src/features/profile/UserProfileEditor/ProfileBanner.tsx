"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { FaCamera } from "react-icons/fa6";

import { MediaPicker } from "@/features/media/MediaPicker/MediaPicker";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { UserAvatar } from "@/ui/components/UserAvatar";
import { AdminButton, Tooltip } from "@/ui/primitives";

import styles from "./ProfileBanner.module.css";

import type {
  AuthorContentStats,
  Profile,
} from "@nextpress/shared/api-contracts";
import type { MediaAsset } from "@nextpress/shared/media";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminTranslate } from "@/lib/i18n/messages";

import type { ProfileAvatar } from "./UserProfileEditor.types";

type ProfileBannerProps = {
  profile: Profile;
  role: RoleName;
  avatar: ProfileAvatar | null;
  canChooseAvatar: boolean;
  canViewContent: boolean;
  disabled: boolean;
  onChooseAvatar: (avatar: ProfileAvatar | null) => void;
  translate: AdminTranslate;
};

// The summary above the panels: avatar (with its change action), identity, role and the author's content counts.
export function ProfileBanner({
  profile,
  role,
  avatar,
  canChooseAvatar,
  canViewContent,
  disabled,
  onChooseAvatar,
  translate,
}: ProfileBannerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const name =
    profile.name || profile.email || translate("users.unnamedAccount");
  const imageUrl = avatar ? avatar.url : (profile.image ?? undefined);

  return (
    <section aria-labelledby="profile-summary-name" className={styles.banner}>
      <svg
        aria-hidden="true"
        className={styles.curves}
        viewBox="0 0 400 200"
        preserveAspectRatio="xMaxYMid slice"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M400 20 C 300 40, 260 120, 180 130 S 60 190, 20 200" />
          <path d="M400 60 C 320 80, 280 150, 200 160 S 90 210, 40 220" />
          <path d="M400 100 C 340 120, 300 180, 230 190 S 130 230, 90 240" />
        </g>
      </svg>

      <div className={styles.identityGroup}>
        <div className={styles.avatarWrap}>
          <UserAvatar name={name} image={imageUrl} size="lg" />
          {canChooseAvatar && (
            <button
              type="button"
              className={styles.cameraButton}
              aria-label={translate("profile.changeImage")}
              disabled={disabled}
              onClick={() => setPickerOpen(true)}
            >
              <FaCamera aria-hidden="true" />
            </button>
          )}
        </div>

        <div className={styles.identity}>
          <h2 id="profile-summary-name" className={styles.name}>
            {name}
          </h2>
          {profile.email && <p className={styles.email}>{profile.email}</p>}
          <div className={styles.roleLine}>
            <RoleBadge role={role} />
          </div>
          {canChooseAvatar && avatar && (
            <div className={styles.avatarActions}>
              <AdminButton
                type="button"
                variant="ghost"
                disabled={disabled}
                onClick={() => onChooseAvatar(null)}
              >
                {translate("profile.removeImage")}
              </AdminButton>
            </div>
          )}
        </div>
      </div>

      <StatsList
        stats={profile.stats}
        authorId={profile.id}
        canViewContent={canViewContent}
        translate={translate}
      />

      {pickerOpen && (
        <MediaPicker
          mode="images"
          title={translate("profile.chooseImage")}
          onCancel={() => setPickerOpen(false)}
          onConfirm={([asset]) => {
            setPickerOpen(false);

            if (asset) {
              onChooseAvatar(toAvatar(asset));
            }
          }}
        />
      )}
    </section>
  );
}

function toAvatar(asset: MediaAsset): ProfileAvatar {
  return { id: asset.id, url: asset.url, alt: asset.alt ?? null };
}

// Each count links to the author-filtered list that uses the same definition. The definition is offered as a
// tooltip and as the accessible description of the value.
function StatsList({
  stats,
  authorId,
  canViewContent,
  translate,
}: {
  stats: AuthorContentStats;
  authorId: string;
  canViewContent: boolean;
  translate: AdminTranslate;
}) {
  const author = encodeURIComponent(authorId);
  const items = [
    {
      key: "posts",
      value: stats.posts,
      label: translate("profile.statPosts"),
      note: translate("profile.statPostsNote"),
      href: `/admin/posts?authorId=${author}&status=PUBLISHED`,
    },
    {
      key: "pages",
      value: stats.pages,
      label: translate("profile.statPages"),
      note: translate("profile.statPagesNote"),
      href: `/admin/pages?authorId=${author}&status=PUBLISHED`,
    },
    {
      key: "drafts",
      value: stats.drafts,
      label: translate("profile.statDrafts"),
      note: translate("profile.statDraftsNote"),
      href: `/admin/posts?authorId=${author}&status=DRAFT`,
    },
  ];

  return (
    <dl className={styles.stats} aria-label={translate("profile.contentStats")}>
      {items.map((item) => (
        <StatItem
          key={item.key}
          label={item.label}
          note={item.note}
          value={item.value}
          href={canViewContent ? item.href : null}
        />
      ))}
    </dl>
  );
}

function StatItem({
  label,
  note,
  value,
  href,
}: {
  label: string;
  note: string;
  value: number;
  href: string | null;
}) {
  const noteId = useId();
  const tooltipId = useId();

  return (
    <Tooltip id={tooltipId} as="div" className={styles.stat} content={note}>
      <dt className={styles.statLabel}>{label}</dt>
      <dd className={styles.statValue}>
        {href ? (
          <Link
            href={href}
            className={styles.statLink}
            aria-describedby={noteId}
          >
            {value}
          </Link>
        ) : (
          <span aria-describedby={noteId}>{value}</span>
        )}
        <span id={noteId} className="sr-only">
          {` ${label}. ${note}`}
        </span>
      </dd>
    </Tooltip>
  );
}
