import { MediaMoveSchema } from "@nextpress/shared/media";

import { bad, ok, oops } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import { moveMedia } from "@/lib/services/media-folders.server";

export const POST = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (request, _context, { session }) => {
    const parsed = MediaMoveSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (
      !parsed.success ||
      new Set(parsed.data?.ids).size !== parsed.data?.ids.length
    ) {
      return bad("Invalid media move");
    }

    try {
      await moveMedia(parsed.data.ids, parsed.data.folderId, session.user);

      return ok({ moved: parsed.data.ids.length });
    } catch (error) {
      return oops(error);
    }
  },
);
