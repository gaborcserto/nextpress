import { SessionDiscoverySchema } from "@nextpress/shared/api-contracts";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";

/** Editors and administrators may delete content; other roles see no delete controls. */
export function useCanDeleteContent() {
  const { data: account } = useSWR("/api/discovery/session", async (url) =>
    SessionDiscoverySchema.parse(await jsonFetcher<unknown>(url)),
  );
  const role = account?.user?.role;

  return role === "ADMIN" || role === "EDITOR";
}
