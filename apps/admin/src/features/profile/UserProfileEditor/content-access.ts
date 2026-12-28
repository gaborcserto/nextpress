import type { RoleName } from "@/lib/auth/roles";

// Roles that open the Media Library and the content lists. The server enforces the same roles;
// this only decides what the profile offers.
export function canOpenContent(role: RoleName | null | undefined) {
  return role === "ADMIN" || role === "EDITOR" || role === "AUTHOR";
}
