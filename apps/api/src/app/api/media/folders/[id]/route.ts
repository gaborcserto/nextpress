import {
  MediaFolderMutationSchema,
  MediaIdSchema,
} from "@nextpress/shared/media";

import { bad, ok, oops } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import {
  deleteMediaFolder,
  getMediaFolderPath,
  MediaFolderConflictError,
  updateMediaFolder,
} from "@/lib/services/media-folders.server";

export const GET = withAuth(
  ["ADMIN", "EDITOR", "AUTHOR"],
  async (_request, context) => {
    const { id } = await context.params;
    const folderId = MediaIdSchema.safeParse(id);

    if (!folderId.success) {
      return bad("Invalid folder");
    }

    try {
      return ok(await getMediaFolderPath(folderId.data));
    } catch (error) {
      return oops(error);
    }
  },
);

export const PATCH = withAuth(["ADMIN", "EDITOR"], async (request, context) => {
  const { id } = await context.params;
  const folderId = MediaIdSchema.safeParse(id);
  const parsed = MediaFolderMutationSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!folderId.success || !parsed.success) {
    return bad("Invalid folder");
  }

  try {
    return ok(
      await updateMediaFolder(
        folderId.data,
        parsed.data.name,
        parsed.data.parentId ?? null,
      ),
    );
  } catch (error) {
    if (error instanceof MediaFolderConflictError) {
      return Response.json(
        { error: "Folder move or name conflicts" },
        { status: 409 },
      );
    }

    return oops(error);
  }
});

export const DELETE = withAuth(
  ["ADMIN", "EDITOR"],
  async (_request, context) => {
    const { id } = await context.params;
    const folderId = MediaIdSchema.safeParse(id);

    if (!folderId.success) {
      return bad("Invalid folder");
    }

    try {
      await deleteMediaFolder(folderId.data);

      return ok({ deleted: true });
    } catch (error) {
      if (error instanceof MediaFolderConflictError) {
        return Response.json(
          { error: "Folder must be empty before deletion" },
          { status: 409 },
        );
      }

      return oops(error);
    }
  },
);
