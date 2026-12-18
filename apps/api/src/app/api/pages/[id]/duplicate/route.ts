import { ok } from "@/lib/api";
import { contentMutationError } from "@/lib/api/content-mutation-error";
import { withAuth } from "@/lib/auth/auth-server";
import { duplicateContentService } from "@/lib/services/content-duplicate.server";

export const runtime = "nodejs";

/**
 * POST /api/pages/[id]/duplicate
 * Creates a new DRAFT copy owned by the duplicating actor.
 */
export const POST = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (_req, ctx, { session }) => {
    const { id } = ctx.params;

    try {
      return ok(await duplicateContentService("PAGE", id, session.user), 201);
    } catch (err) {
      return contentMutationError(err, "update");
    }
  },
  "create-content",
);
