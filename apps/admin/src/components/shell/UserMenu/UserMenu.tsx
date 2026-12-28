"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  FaCircleUser,
  FaFileLines,
  FaPenToSquare,
  FaRightFromBracket,
  FaSliders,
} from "react-icons/fa6";

import { isRole } from "@/lib/auth/roles";
import { useTranslations } from "@/lib/i18n/use-translations";
import { RoleBadge } from "@/ui/components/RoleBadge";
import { UserAvatar } from "@/ui/components/UserAvatar";
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  DropdownDivider,
  DropdownLabel,
} from "@/ui/primitives/Dropdown";

import { useSignOut } from "./UserMenu.hooks";

import type { UserMenuProps } from "./UserMenu.types";

// Posts and drafts are editing destinations; subscribers have no content screens.
const contentRoles = ["ADMIN", "EDITOR", "AUTHOR"] as const;

export default function UserMenu({ account }: UserMenuProps) {
  const translate = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const handleSignOut = useSignOut();

  const name = account?.name || account?.email || translate("general.account");
  const image = account?.image ?? undefined;
  const canEditContent =
    isRole(account?.role) &&
    contentRoles.some((role) => role === account?.role);
  const authorFilter = account?.id
    ? `authorId=${encodeURIComponent(account.id)}`
    : null;

  return (
    <Dropdown align="end">
      {/* No explicit label: the accessible name comes from the visible content (WCAG 2.5.3), plus the screen-reader-only action. */}
      {/* Avatar only at every width; the accessible name is the initials plus the screen-reader action. */}
      <DropdownTrigger className="admin-account-trigger admin-button-square">
        <UserAvatar name={name} image={image} size="sm" />
        <span className="sr-only">{translate("general.openUserMenu")}</span>
      </DropdownTrigger>

      <DropdownMenu
        aria-label={translate("general.userMenu")}
        className="admin-account-menu"
      >
        <DropdownLabel>
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar
              name={name}
              image={image}
              size="md"
              className="shrink-0"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{name}</span>
              {account?.email && (
                <span className="truncate text-xs text-(--text-muted)">
                  {account.email}
                </span>
              )}
              {isRole(account?.role) && (
                <span className="mt-1">
                  <RoleBadge role={account.role} />
                </span>
              )}
            </div>
          </div>
        </DropdownLabel>

        <DropdownDivider />

        <DropdownItem
          itemKey="profile"
          startIcon={<FaCircleUser aria-hidden="true" />}
          aria-current={pathname === "/admin/profile" ? "page" : undefined}
          onClick={() => router.push("/admin/profile")}
        >
          {translate("profile.title")}
        </DropdownItem>

        {canEditContent && authorFilter && (
          <>
            <DropdownItem
              itemKey="my-posts"
              startIcon={<FaFileLines aria-hidden="true" />}
              onClick={() => router.push(`/admin/posts?${authorFilter}`)}
            >
              {translate("profile.myPosts")}
            </DropdownItem>
            <DropdownItem
              itemKey="my-drafts"
              startIcon={<FaPenToSquare aria-hidden="true" />}
              onClick={() =>
                router.push(`/admin/posts?${authorFilter}&status=DRAFT`)
              }
            >
              {translate("profile.myDrafts")}
            </DropdownItem>
          </>
        )}

        <DropdownItem
          itemKey="preferences"
          startIcon={<FaSliders aria-hidden="true" />}
          onClick={() => router.push("/admin/profile#preferences")}
        >
          {translate("profile.preferences")}
        </DropdownItem>

        <DropdownDivider />

        <DropdownItem
          itemKey="logout"
          color="danger"
          startIcon={<FaRightFromBracket aria-hidden="true" />}
          onClick={handleSignOut}
        >
          {translate("auth.signOut")}
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
}
