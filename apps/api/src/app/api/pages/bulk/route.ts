import { BulkContentCommandSchema } from "@nextpress/shared/api-contracts";

import { bad, ok } from "@/lib/api";
import { contentMutationError } from "@/lib/api/content-mutation-error";
import { withAuth } from "@/lib/auth/auth-server";
import { applyBulkContentService } from "@/lib/services/content-bulk.server";

export const runtime = "nodejs";

/**
 * POST /api/pages/bulk
 * Partial success: the response reports an outcome for every selected item.
 */
export const POST = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (req, _ctx, { session }) => {
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return bad("Invalid JSON");
    }

    const command = BulkContentCommandSchema.safeParse(body);

    if (!command.success) {
      return bad("Invalid bulk content command");
    }

    try {
      return ok(
        await applyBulkContentService("PAGE", command.data, session.user),
      );
    } catch (err) {
      return contentMutationError(err, "update");
    }
  },
  "content",
);
