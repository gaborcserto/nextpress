import type { RoleName } from "@/lib/auth/roles";

// The signed-in account as the server renders it. The header reads it from the layout, so a saved profile
// appears after router.refresh, without waiting for the client session to refetch.
export type ShellAccount = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: RoleName | null;
};
