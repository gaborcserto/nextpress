import { useState } from "react";

import type { UserRow } from "./UsersScreen.types";

// Client-side search and filters over the loaded users; the list is never refetched for a filter.
export function useUserFilters(users: UserRow[]) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const visibleUsers = users.filter(
    (user) =>
      `${user.name ?? ""} ${user.email ?? ""}`
        .toLocaleLowerCase()
        .includes(query) &&
      (!roleFilter || (user.roleName ?? "SUBSCRIBER") === roleFilter) &&
      (!verificationFilter ||
        String(user.emailVerified) === verificationFilter),
  );

  return {
    search,
    setSearch,
    roleFilter,
    setRoleFilter,
    verificationFilter,
    setVerificationFilter,
    visibleUsers,
  };
}

export type UserFilters = ReturnType<typeof useUserFilters>;
