import type { AdminUserListItem } from "@nextpress/shared/api-contracts";

import type { RoleName } from "@/lib/auth/roles";

export type UserRow = AdminUserListItem;

export type CreateUserValues = {
  email: string;
  name: string;
  role: RoleName;
  password: string;
};
