import { usePathname } from "next/navigation";
import { FaTimes } from "react-icons/fa";
import {
  TbLayoutSidebarLeftCollapseFilled,
  TbLayoutSidebarRightExpandFilled,
} from "react-icons/tb";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import { NavItem } from "../NavItem";
import {
  activeNavigationHref,
  administrationItems,
  publishingNavigationItems,
  siteNavigationItems,
} from "./Sidebar.navigation";

import type { NavConfig, SidebarProps } from "./Sidebar.types";

type NavigationGroup = {
  label: string;
  items: readonly NavConfig[];
};

export default function Sidebar({
  collapsed,
  role,
  onItemClickAction,
  onCloseAction,
  onToggleCollapsedAction,
}: SidebarProps) {
  const translate = useTranslations();
  const pathname = usePathname();
  const sectionGroups: NavigationGroup[] = [
    {
      label: translate("general.navigation.publishing"),
      items: publishingNavigationItems(role),
    },
  ];
  const siteItems = siteNavigationItems(role);

  if (siteItems.length) {
    sectionGroups.push({
      label: translate("general.navigation.site"),
      items: siteItems,
    });
  }

  const groups: readonly NavigationGroup[] =
    role === "ADMIN"
      ? [
          ...sectionGroups,
          {
            label: translate("general.navigation.administration"),
            items: administrationItems,
          },
        ]
      : sectionGroups;

  const activeHref = activeNavigationHref(
    pathname,
    groups.flatMap(({ items }) => items),
  );

  return (
    <div className="admin-sidebar" data-collapsed={collapsed}>
      <SidebarNavigation
        collapsed={collapsed}
        groups={groups}
        activeHref={activeHref}
        onItemClickAction={onItemClickAction}
        onCloseAction={onCloseAction}
      />
      {onToggleCollapsedAction && (
        <SidebarFooter
          collapsed={collapsed}
          onToggleCollapsedAction={onToggleCollapsedAction}
        />
      )}
    </div>
  );
}

function SidebarNavigation({
  collapsed,
  groups,
  activeHref,
  onItemClickAction,
  onCloseAction,
}: {
  collapsed: boolean;
  groups: readonly NavigationGroup[];
  activeHref: string | undefined;
  onItemClickAction?: () => void;
  onCloseAction?: () => void;
}) {
  const translate = useTranslations();

  return (
    <nav
      aria-label={translate("general.adminNavigation")}
      className="admin-sidebar-nav"
    >
      <div className="admin-sidebar-heading">
        <span className="admin-wordmark" aria-label="nextpress.">
          {collapsed ? "np" : "nextpress"}
          <span aria-hidden="true">.</span>
        </span>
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
  );
}

function SidebarFooter({
  collapsed,
  onToggleCollapsedAction,
}: {
  collapsed: boolean;
  onToggleCollapsedAction: () => void;
}) {
  const translate = useTranslations();
  const collapseLabel = collapsed
    ? translate("general.expandSidebar")
    : translate("general.collapseSidebar");

  return (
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
  );
}
