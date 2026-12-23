import { useUserCreate } from "./use-user-create";
import { useUserDelete } from "./use-user-delete";
import { useUserDirectory } from "./use-user-directory";
import { useUserRoleEdit } from "./use-user-role-edit";

// The account screen's state, composed from the directory, creation, role editing and deletion.
export function useUsersScreen() {
  const directory = useUserDirectory();
  const create = useUserCreate({
    reload: directory.reload,
    setError: directory.setError,
  });
  const roles = useUserRoleEdit({
    setUsers: directory.setUsers,
    setError: directory.setError,
    reload: directory.reload,
  });
  const remove = useUserDelete({
    setUsers: directory.setUsers,
    setError: directory.setError,
  });

  return {
    users: directory.users,
    loading: directory.loading,
    error: directory.error,
    reload: directory.reload,
    ...create,
    ...roles,
    ...remove,
  };
}
