import {
  FaCog,
  FaCopy,
  FaHome,
  FaImages,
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

export function editorialNavigationItems(
  role: string | null | undefined,
): readonly NavConfig[] {
  if (!role || role === "SUBSCRIBER") {
    return publishingItems;
  }

  return [
    ...publishingItems,
    {
      href: "/admin/settings/menus",
      label: "general.navigation.menus",
      icon: FaStream,
    },
    {
      href: "/admin/media",
      label: "media.library",
      icon: FaImages,
    },
  ];
}
