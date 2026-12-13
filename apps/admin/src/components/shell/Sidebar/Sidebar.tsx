"use client";

import { usePathname } from "next/navigation";
import {
  FaCog,
  FaCopy,
  FaHome,
  FaImages,
  FaNewspaper,
  FaStream,
  FaTags,
  FaTimes,
  FaUsers,
} from "react-icons/fa";
import {
  TbLayoutSidebarLeftCollapseFilled,
  TbLayoutSidebarRightExpandFilled,
} from "react-icons/tb";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminLogo } from "@/ui/components/AdminLogo";
import { AdminButton } from "@/ui/primitives/Buttons";

import { NavItem } from "../NavItem";

import type { NavConfig, SidebarProps } from "./Sidebar.types";

const publishingItems: readonly NavConfig[] = [
  { href: "/admin", label: "general.navigation.dashboard", icon: FaHome },
  { href: "/admin/pages", label: "general.navigation.pages", icon: FaCopy },
  {
    href: "/admin/posts",
    label: "general.navigation.posts",
    icon: FaNewspaper,
  },
  { href: "/admin/taxonomy", label: "taxonomy.title", icon: FaTags },
];

const administrationItems: readonly NavConfig[] = [
  { href: "/admin/users", label: "users.title", icon: FaUsers },
  {
    href: "/admin/settings",
    label: "general.navigation.settings",
    icon: FaCog,
  },
];

export default function Sidebar({
  collapsed,
  role,
  onItemClickAction,
  onCloseAction,
  onToggleCollapsedAction,
}: SidebarProps) {
  const translate = useTranslations();

  const pathname = usePathname();
  const editorialItems =
    role && role !== "SUBSCRIBER"
      ? [
          ...publishingItems,
          {
            href: "/admin/settings/menus",
            label: "general.navigation.menus" as const,
            icon: FaStream,
          },
          {
            href: "/admin/media",
            label: "media.library" as const,
            icon: FaImages,
          },
        ]
      : publishingItems;
  const collapseLabel = collapsed
    ? translate("general.expandSidebar")
    : translate("general.collapseSidebar");
  const groups =
    role === "ADMIN"
      ? [
          {
            label: translate("general.navigation.publishing"),
            items: editorialItems,
          },
          {
            label: translate("general.navigation.administration"),
            items: administrationItems,
          },
        ]
      : [
          {
            label: translate("general.navigation.publishing"),
            items: editorialItems,
          },
        ];

  const activeHref = groups
    .flatMap(({ items }) => items)
    .reduce<string | undefined>((active, { href }) => {
      const matches =
        pathname === href ||
        (href !== "/admin" && pathname.startsWith(href + "/"));

      return matches && href.length > (active?.length ?? 0) ? href : active;
    }, undefined);

  return (
    <div className="admin-sidebar" data-collapsed={collapsed}>
      <nav
        aria-label={translate("general.adminNavigation")}
        className="admin-sidebar-nav"
      >
        <div className="admin-sidebar-heading">
          <AdminLogo collapsed={collapsed} />
          {onCloseAction && (
            <AdminButton
              type="button"
              aria-label={translate("general.closeNavigation")}
              variant="ghost"
              className="admin-button-square admin-nav-trigger"
              onClick={onCloseAction}
            >
              <FaTimes size={18} aria-hidden="true" />
            </AdminButton>
          )}
        </div>
        {groups.map(({ label, items }) => (
          <div key={label} className="admin-nav-section">
            <p className={collapsed ? "sr-only" : "admin-nav-label"}>{label}</p>
            <ul aria-label={label} className="admin-nav-group">
              {items.map(({ href, label: itemLabel, icon }) => (
                <li key={href}>
                  <NavItem
                    href={href}
                    label={translate(itemLabel)}
                    IconAction={icon}
                    active={href === activeHref}
                    collapsed={collapsed}
                    onClickAction={onItemClickAction}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {onToggleCollapsedAction && (
        <div className="admin-sidebar-footer">
          <button
            type="button"
            aria-label={collapseLabel}
            className="admin-nav-link"
            onClick={onToggleCollapsedAction}
          >
            {collapsed ? (
              <TbLayoutSidebarLeftCollapseFilled size={18} aria-hidden="true" />
            ) : (
              <TbLayoutSidebarRightExpandFilled size={18} aria-hidden="true" />
            )}
            {!collapsed && <span>{translate("general.collapse")}</span>}
          </button>
        </div>
      )}
    </div>
  );
}
