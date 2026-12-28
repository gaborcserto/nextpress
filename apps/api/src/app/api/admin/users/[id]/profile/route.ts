export const runtime = "nodejs";

import { ProfileUpdateSchema } from "@nextpress/shared/api-contracts";
import { writeServerLog } from "@nextpress/shared/server-logging";

import { bad, notfound, ok, oops } from "@/lib/api";
import { apiLogContext } from "@/lib/api/request-log-context.server";
import { withAuth } from "@/lib/auth/auth-server";
import {
  InvalidAvatarError,
  readProfile,
  writeProfile,
} from "@/lib/services/profile.server";

// An administrator reads and edits the personal fields of any account. Roles stay on the role route.
export const GET = withAuth(["ADMIN"], async (_req, ctx, auth) => {
  if (!ctx.params.id || ctx.params.id.length > 64) {
    return bad("Invalid user ID");
  }

  try {
    const profile = await readProfile(ctx.params.id, {
      id: auth.session.user.id,
      role: auth.roleName,
    });

    return profile ? ok(profile) : notfound("User not found");
  } catch (error) {
    return oops(error);
  }
});

export const PATCH = withAuth(
  ["ADMIN"],
  async (req, ctx, auth) => {
    if (!ctx.params.id || ctx.params.id.length > 64) {
      return bad("Invalid user ID");
    }

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return bad("Invalid JSON");
    }

    const parsed = ProfileUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return bad(parsed.error.issues[0]?.message ?? "Invalid profile");
    }

    try {
      const profile = await writeProfile(ctx.params.id, parsed.data, {
        id: auth.session.user.id,
        role: auth.roleName,
      });

      if (!profile) {
        return notfound("User not found");
      }

      writeServerLog("api", "user.profile.updated", {
        ...apiLogContext(),
        actorId: auth.session.user.id,
        targetId: ctx.params.id,
      });

      return ok(profile);
    } catch (error) {
      if (error instanceof InvalidAvatarError) {
        return bad(error.message);
      }

      return oops(error);
    }
  },
  "users",
);
