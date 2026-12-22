"use client";

import { useRouter } from "next/navigation";
import { FaCircleUser, FaRightFromBracket } from "react-icons/fa6";

import { isRole, roleMessageKeys } from "@/lib/auth/roles";
import { useTranslations } from "@/lib/i18n/use-translations";
import { avatarInitials, UserAvatar } from "@/ui/components/UserAvatar";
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

export default function UserMenu({ name, image, role }: UserMenuProps) {
  const translate = useTranslations();
  const router = useRouter();
  const handleSignOut = useSignOut();

  // The initials are visible text, so the accessible name must contain them (WCAG 2.5.3).
  const triggerLabel = `${avatarInitials(name)}, ${translate("general.openUserMenu")}`;

  return (
    <Dropdown align="end">
      <DropdownTrigger
        ariaLabel={triggerLabel}
        className="admin-account-trigger admin-button-square"
      >
        <UserAvatar name={name} image={image} size="sm" />
      </DropdownTrigger>

      <DropdownMenu
        aria-label={translate("general.userMenu")}
        className="admin-account-menu"
      >
        <DropdownLabel>
          <div className="flex flex-col">
            <span className="text-sm wrap-anywhere">{name}</span>
            <span className="text-xs text-(--text-muted) wrap-anywhere">
              {isRole(role)
                ? translate(roleMessageKeys[role])
                : (role ?? translate("roles.user"))}
            </span>
          </div>
        </DropdownLabel>

        <DropdownDivider />

        <DropdownItem
          itemKey="profile"
          startIcon={<FaCircleUser />}
          onClick={() => router.push("/admin/profile")}
        >
          {translate("general.navigation.profile")}
        </DropdownItem>

        <DropdownItem
          itemKey="logout"
          color="danger"
          startIcon={<FaRightFromBracket />}
          onClick={handleSignOut}
        >
          {translate("auth.signOut")}
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
}
