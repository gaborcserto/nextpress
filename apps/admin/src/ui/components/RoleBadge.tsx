"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Badge } from "@/ui/primitives/Badge";

import type { RoleName } from "@/lib/auth/roles";

const roleStyles: Record<RoleName, string> = {
  ADMIN: "admin-role-badge--admin",
  EDITOR: "admin-role-badge--editor",
  AUTHOR: "admin-role-badge--author",
  SUBSCRIBER: "admin-role-badge--subscriber",
};

const roleLabels = {
  ADMIN: "roles.admin",
  EDITOR: "roles.editor",
  AUTHOR: "roles.author",
  SUBSCRIBER: "roles.subscriber",
} as const;

export function RoleBadge({ role }: { role: string }) {
  const translate = useTranslations();
  const supportedRole = Object.hasOwn(roleStyles, role)
    ? (role as RoleName)
    : null;

  return (
    <Badge
      className={
        supportedRole ? roleStyles[supportedRole] : "admin-role-badge--unknown"
      }
    >
      {supportedRole ? translate(roleLabels[supportedRole]) : role}
    </Badge>
  );
}
