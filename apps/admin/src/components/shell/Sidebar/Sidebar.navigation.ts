import {
  FaCog,
  FaCopy,
  FaHome,
  FaImages,
  FaLayerGroup,
  FaNewspaper,
  FaStream,
  FaTags,
  FaUsers,
} from "react-icons/fa";

import type { NavConfig } from "./Sidebar.types";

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

export const administrationItems: readonly NavConfig[] = [
  { href: "/admin/users", label: "users.title", icon: FaUsers },
  {
    href: "/admin/settings",
    label: "general.navigation.settings",
    icon: FaCog,
  },
];

/** The longest matching href wins, so nested sections highlight their own item only. */
export function activeNavigationHref(
  pathname: string,
  items: readonly NavConfig[],
): string | undefined {
  return items.reduce<string | undefined>((active, { href }) => {
    const matches =
      pathname === href ||
      (href !== "/admin" && pathname.startsWith(href + "/"));

    return matches && href.length > (active?.length ?? 0) ? href : active;
  }, undefined);
}

const mediaItem: NavConfig = {
  href: "/admin/media",
  label: "media.library",
  icon: FaImages,
};

/** Dashboard stays standalone; Media belongs to the publishing work of editing roles. */
export function publishingNavigationItems(
  role: string | null | undefined,
): readonly NavConfig[] {
  if (!role || role === "SUBSCRIBER") {
    return publishingItems;
  }

  return [...publishingItems, mediaItem];
}

/** The Homepage is edited by administrators and editors only, because it has no author. */
export function siteNavigationItems(
  role: string | null | undefined,
): readonly NavConfig[] {
  if (!role || role === "SUBSCRIBER") {
    return [];
  }

  const homepage: NavConfig[] =
    role === "ADMIN" || role === "EDITOR"
      ? [
          {
            href: "/admin/homepage",
            label: "general.navigation.homepage",
            icon: FaLayerGroup,
          },
        ]
      : [];

  return [
    ...homepage,
    {
      href: "/admin/settings/menus",
      label: "general.navigation.menus",
      icon: FaStream,
    },
  ];
}

export function editorialNavigationItems(
  role: string | null | undefined,
): readonly NavConfig[] {
  return [...publishingNavigationItems(role), ...siteNavigationItems(role)];
}
