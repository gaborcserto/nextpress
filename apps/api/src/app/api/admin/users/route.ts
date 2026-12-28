export const runtime = "nodejs";

import { ok, internalError } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import { listAdminUsers } from "@/lib/services/profile.server";

// The Users list. Content counts follow the viewer's read scope, so every count links to a list that agrees with it.
export const GET = withAuth(["ADMIN"], async (_req, _ctx, auth) => {
  try {
    const users = await listAdminUsers(
      { id: auth.session.user.id, role: auth.roleName },
      500,
    );

    return ok(users);
  } catch (error) {
    return internalError(error);
  }
});
