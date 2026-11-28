import type { IconType } from "react-icons";

import type { RoleName } from "@/lib/auth/roles";
import type { AdminMessageKey } from "@/lib/i18n/messages";

export type NavConfig = {
  href: string;
  label: AdminMessageKey;
  icon: IconType;
};

export type SidebarProps = {
  collapsed: boolean;
  role: RoleName | null;
  onItemClickAction?: () => void;
  onCloseAction?: () => void;
  onToggleCollapsedAction?: () => void;
};
