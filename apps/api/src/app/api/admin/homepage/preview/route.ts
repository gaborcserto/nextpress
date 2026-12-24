import { HomepageDraftPreviewSchema } from "@nextpress/shared/homepage-settings";

import { bad, internalError, ok } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import { resolveDraftHomepage } from "@/lib/public/homepage.server";
import { readHomepageReferenceLabels } from "@/lib/settings/homepage-settings.server";

export const runtime = "nodejs";

/**
 * Resolves the Home page editor's unsaved composition for Live Preview. Only the editor side
 * receives draft selections; the public homepage endpoint never accepts them.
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

    const parsed = HomepageDraftPreviewSchema.safeParse(body);

    if (!parsed.success) {
      return bad("Invalid homepage preview payload");
    }

    try {
      // Labels follow the unsaved selection, so every picked story is identifiable in the editor.
      return ok({
        homepage: await resolveDraftHomepage(
          parsed.data.composition,
          parsed.data.template,
        ),
        references: await readHomepageReferenceLabels(
          parsed.data.composition,
          session.user,
        ),
      });
    } catch (error) {
      return internalError(error);
    }
  },
);
