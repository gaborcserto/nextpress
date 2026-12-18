import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { MediaFolderBrowseSchema } from "@nextpress/shared/media";

import {
  ContentNotFoundError,
  type ContentActor,
} from "@/lib/auth/content-access";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

export class MediaFolderConflictError extends Error {}

function hasPrismaCode(error: unknown, code: string) {
  return error instanceof Error && "code" in error && error.code === code;
}

export async function listMediaFolders(input: unknown) {
  const { parentId, cursor, limit } = MediaFolderBrowseSchema.parse(input);

  if (cursor) {
    const cursorFolder = await prisma.mediaFolder.findUnique({
      where: { id: cursor },
      select: { parentId: true },
    });

    if (!cursorFolder || cursorFolder.parentId !== (parentId ?? null)) {
      throw new ContentNotFoundError();
    }
  }

  const folders = await prisma.mediaFolder.findMany({
    where: { parentId: parentId ?? null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      name: true,
      parentId: true,
      _count: { select: { children: true, media: true } },
    },
  });

  const hasMore = folders.length > limit;
  const items = folders.slice(0, limit).map(({ _count, ...folder }) => ({
    ...folder,
    childCount: _count.children,
    mediaCount: _count.media,
  }));

  return { items, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null };
}

export async function getMediaFolderPath(id: string) {
  const path = await prisma.$queryRaw<
    { id: string; name: string; parentId: string | null }[]
  >`
    WITH RECURSIVE folder_path AS (
      SELECT id, name, "parentId", ARRAY[id]::text[] AS visited, 0 AS depth
      FROM "MediaFolder"
      WHERE id = ${id}
      UNION ALL
      SELECT parent.id, parent.name, parent."parentId",
             child.visited || parent.id, child.depth + 1
      FROM "MediaFolder" parent
      JOIN folder_path child ON parent.id = child."parentId"
      WHERE NOT parent.id = ANY(child.visited)
    )
    SELECT id, name, "parentId"
    FROM folder_path
    ORDER BY depth DESC
  `;

  if (!path.length) {
    throw new ContentNotFoundError();
  }

  return path;
}

async function assertParentExists(
  parentId: string | null,
  db: Prisma.TransactionClient,
) {
  if (
    parentId &&
    !(await db.mediaFolder.findUnique({
      where: { id: parentId },
      select: { id: true },
    }))
  ) {
    throw new ContentNotFoundError();
  }
}

export async function createMediaFolder(name: string, parentId: string | null) {
  try {
    return await prisma.$transaction(
      async (db) => {
        await assertParentExists(parentId, db);

        return db.mediaFolder.create({
          data: { name, parentId },
          select: { id: true, name: true, parentId: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (hasPrismaCode(error, "P2002") || hasPrismaCode(error, "P2034")) {
      throw new MediaFolderConflictError();
    }

    throw error;
  }
}

async function assertAcyclicMove(
  folderId: string,
  parentId: string | null,
  db: Prisma.TransactionClient,
) {
  let currentId = parentId;

  while (currentId) {
    if (currentId === folderId) {
      throw new MediaFolderConflictError();
    }

    const parent = await db.mediaFolder.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });

    if (!parent) {
      throw new ContentNotFoundError();
    }

    currentId = parent.parentId;
  }
}

export async function updateMediaFolder(
  id: string,
  name: string,
  parentId: string | null,
) {
  try {
    return await prisma.$transaction(
      async (db) => {
        if (
          !(await db.mediaFolder.findUnique({
            where: { id },
            select: { id: true },
          }))
        ) {
          throw new ContentNotFoundError();
        }

        await assertParentExists(parentId, db);
        await assertAcyclicMove(id, parentId, db);

        return db.mediaFolder.update({
          where: { id },
          data: { name, parentId },
          select: { id: true, name: true, parentId: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (hasPrismaCode(error, "P2002") || hasPrismaCode(error, "P2034")) {
      throw new MediaFolderConflictError();
    }

    throw error;
  }
}

export async function deleteMediaFolder(id: string) {
  try {
    await prisma.$transaction(
      async (db) => {
        const folder = await db.mediaFolder.findUnique({
          where: { id },
          select: { _count: { select: { children: true, media: true } } },
        });

        if (!folder) {
          throw new ContentNotFoundError();
        }

        if (folder._count.children || folder._count.media) {
          throw new MediaFolderConflictError();
        }

        await db.mediaFolder.delete({ where: { id } });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (hasPrismaCode(error, "P2003") || hasPrismaCode(error, "P2034")) {
      throw new MediaFolderConflictError();
    }

    throw error;
  }
}

export async function moveMedia(
  ids: string[],
  folderId: string | null,
  actor: ContentActor,
) {
  await prisma.$transaction(
    async (db) => {
      if (
        folderId &&
        !(await db.mediaFolder.findUnique({
          where: { id: folderId },
          select: { id: true },
        }))
      ) {
        throw new ContentNotFoundError();
      }

      const result = await db.media.updateMany({
        where: { id: { in: ids }, ...mediaScope(actor) },
        data: { folderId },
      });

      if (result.count !== ids.length) {
        throw new ContentNotFoundError();
      }
    },
    { isolationLevel: "Serializable" },
  );
}

function mediaScope(actor: ContentActor) {
  return actor.role === "AUTHOR" ? { uploadedById: actor.id } : {};
}
