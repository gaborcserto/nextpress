import type { RoleName } from "@nextpress/shared/roles";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export * from "@nextpress/shared/roles";

export const roleMessageKeys = {
  ADMIN: "settings.roles.admin",
  EDITOR: "settings.roles.editor",
  AUTHOR: "settings.roles.author",
  SUBSCRIBER: "settings.roles.subscriber",
} as const satisfies Record<RoleName, AdminMessageKey>;
