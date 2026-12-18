import {
  MediaFolderBrowseSchema,
  MediaFolderMutationSchema,
} from "@nextpress/shared/media";

import { bad, ok, oops } from "@/lib/api";
import { withAuth } from "@/lib/auth/auth-server";
import {
  createMediaFolder,
  listMediaFolders,
  MediaFolderConflictError,
} from "@/lib/services/media-folders.server";

export const GET = withAuth(["ADMIN", "EDITOR", "AUTHOR"], async (request) => {
  try {
    const { searchParams } = new URL(request.url);
    const parentId = searchParams.get("parentId");
    const cursor = searchParams.get("cursor");
    const limit = searchParams.get("limit");
    const parsed = MediaFolderBrowseSchema.safeParse({
      ...(parentId !== null ? { parentId: parentId || null } : {}),
      ...(cursor ? { cursor } : {}),
      ...(limit ? { limit } : {}),
    });

    if (!parsed.success) {
      return bad("Invalid folder query");
    }

    return ok(await listMediaFolders(parsed.data));
  } catch (error) {
    return oops(error);
  }
});

export const POST = withAuth(["ADMIN", "EDITOR"], async (request) => {
  const parsed = MediaFolderMutationSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return bad("Invalid folder");
  }

  try {
    return ok(
      await createMediaFolder(parsed.data.name, parsed.data.parentId ?? null),
      201,
    );
  } catch (error) {
    if (error instanceof MediaFolderConflictError) {
      return Response.json({ error: "Folder already exists" }, { status: 409 });
    }

    return oops(error);
  }
});
