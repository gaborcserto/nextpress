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

import type { Authed } from "@/lib/auth/auth-server";

// Every signed-in account reads and edits only its own profile. Role, identity and session data are not reachable here.
export const GET = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR", "SUBSCRIBER"],
  async (_req, _ctx, auth) => {
    try {
      const profile = await readProfile(auth.session.user.id, actorOf(auth));

      return profile ? ok(profile) : notfound("Account not found");
    } catch (error) {
      return oops(error);
    }
  },
);

export const PATCH = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR", "SUBSCRIBER"],
  async (req, _ctx, auth) => {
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
      const profile = await writeProfile(
        auth.session.user.id,
        parsed.data,
        actorOf(auth),
      );

      if (!profile) {
        return notfound("Account not found");
      }

      writeServerLog("api", "profile.updated", {
        ...apiLogContext(),
        actorId: auth.session.user.id,
        targetId: auth.session.user.id,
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

function actorOf(auth: Authed) {
  return { id: auth.session.user.id, role: auth.roleName };
}
