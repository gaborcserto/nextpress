import { ROLES, roleMessageKeys } from "@/lib/auth/roles";
import { ToolbarSearch } from "@/ui/components/DataList/ToolbarSearch";
import { Select } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { UserFilters } from "./use-user-filters";

type UsersFilterToolbarProps = {
  filters: UserFilters;
  translate: AdminTranslate;
};

// Search by name or email, and filter by role and verification state.
export function UsersFilterToolbar({
  filters,
  translate,
}: UsersFilterToolbarProps) {
  return (
    <form
      className="admin-filter-toolbar admin-list-toolbar"
      role="search"
      onSubmit={(event) => event.preventDefault()}
    >
      <ToolbarSearch
        aria-label={translate("users.search")}
        placeholder={translate("users.searchPlaceholder")}
        type="search"
        value={filters.search}
        onChange={(event) => filters.setSearch(event.target.value)}
      />
      <Select
        aria-label={translate("users.role")}
        value={filters.roleFilter}
        onChangeAction={filters.setRoleFilter}
        options={[
          { value: "", label: translate("users.allRoles") },
          ...ROLES.map((role) => ({
            value: role,
            label: translate(roleMessageKeys[role]),
          })),
        ]}
      />
      <Select
        aria-label={translate("users.verified")}
        value={filters.verificationFilter}
        onChangeAction={filters.setVerificationFilter}
        options={[
          { value: "", label: translate("users.allVerificationStates") },
          { value: "true", label: translate("users.verified") },
          { value: "false", label: translate("users.unverified") },
        ]}
      />
    </form>
  );
}
