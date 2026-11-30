import { unsupportedMediaAnimationIssue } from "@nextpress/shared/api-contracts";
import { maxImageUploadRequestBytes } from "@nextpress/shared/media";
import { writeServerLog } from "@nextpress/shared/server-logging";
import { ZodError } from "zod";

import { bad, ok, oops } from "@/lib/api";
import {
  ImageRequestBodyError,
  readBoundedJson,
} from "@/lib/api/image-request-body.server";
import { apiLogContext } from "@/lib/api/request-log-context.server";
import { withAuth } from "@/lib/auth/auth-server";
import { tooManyRequests } from "@/lib/security/rate-limit.server";
import { UnsupportedMediaAnimationError } from "@/lib/services/media-image.server";
import {
  listMedia,
  uploadMedia,
  MediaValidationError,
  MediaBusyError,
} from "@/lib/services/media.server";

export const runtime = "nodejs";
export const maxDuration = 90;

export const GET = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (_req, _ctx, { session }) => {
    try {
      return ok(await listMedia(session.user));
    } catch {
      return oops();
    }
  },
);

export const POST = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (req, _ctx, { session }) => {
    try {
      const media = await uploadMedia(
        await readBoundedJson(req, maxImageUploadRequestBytes, 15_000),
        session.user,
      );
      writeServerLog("api", "media.uploaded", {
        ...apiLogContext(),
        actorId: session.user.id,
        targetId: media.id,
      });

      return ok(media, 201);
    } catch (error) {
      if (error instanceof ImageRequestBodyError) {
        return Response.json(
          {
            error:
              error.status === 413
                ? "Image upload too large"
                : error.status === 408
                  ? "Image upload timed out"
                  : "Invalid image upload",
          },
          { status: error.status },
        );
      }

      if (error instanceof MediaBusyError) {
        return tooManyRequests(1);
      }

      if (error instanceof UnsupportedMediaAnimationError) {
        return bad("Unsupported image animation", {
          issues: [
            {
              path: "data",
              message: "Use GIF for animated images.",
              code: unsupportedMediaAnimationIssue,
            },
          ],
        });
      }

      if (
        error instanceof ZodError ||
        error instanceof MediaValidationError ||
        error instanceof SyntaxError
      ) {
        return bad("Invalid image upload");
      }

      return oops(error);
    }
  },
  "create-content",
  "application/json",
);
