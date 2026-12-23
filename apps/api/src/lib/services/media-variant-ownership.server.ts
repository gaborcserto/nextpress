import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { randomUUID } from "node:crypto";

import type { Prisma } from "@nextpress/db";

export async function acquireVariantLease(mediaId: string) {
  const token = randomUUID();

  return prisma.$transaction(async (tx) => {
    const media = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "Media" WHERE id = ${mediaId} FOR UPDATE`;

    if (!media.length) {
      return { status: "missing_media" as const };
    }

    const leases = await tx.$queryRaw<{ token: string }[]>`
      INSERT INTO "MediaVariantLease" ("mediaId", token, "expiresAt")
      VALUES (${mediaId}, ${token}, timezone('UTC', clock_timestamp()) + interval '2 minutes')
      ON CONFLICT ("mediaId") DO UPDATE SET token = EXCLUDED.token, "expiresAt" = EXCLUDED."expiresAt"
      WHERE "MediaVariantLease"."expiresAt" <= timezone('UTC', clock_timestamp())
      RETURNING token`;

    return leases.length
      ? { status: "acquired" as const, token }
      : { status: "busy" as const };
  });
}

export async function lockVariantLease(
  tx: Prisma.TransactionClient,
  mediaId: string,
  token: string,
) {
  const rows = await tx.$queryRaw<{ token: string }[]>`
    SELECT token FROM "MediaVariantLease"
    WHERE "mediaId" = ${mediaId} AND token = ${token} AND "expiresAt" > timezone('UTC', clock_timestamp())
    FOR UPDATE`;

  return rows.length === 1;
}

export async function registerVariantAttemptFile(input: {
  mediaId: string;
  sourceKey: string;
  mime: string;
  token: string;
  key: string;
}) {
  const { mediaId, sourceKey, mime, token, key } = input;

  return prisma.$transaction(async (tx) => {
    const media = await tx.$queryRaw<
      { key: string | null; mime: string }[]
    >`SELECT key, mime FROM "Media" WHERE id = ${mediaId} FOR UPDATE`;

    if (
      media[0]?.key !== sourceKey ||
      media[0]?.mime !== mime ||
      !(await lockVariantLease(tx, mediaId, token))
    ) {
      return false;
    }

    await tx.mediaVariantAttemptFile.create({ data: { key, mediaId, token } });

    return true;
  });
}

export async function releaseVariantLease(mediaId: string, token: string) {
  await prisma.mediaVariantLease.deleteMany({ where: { mediaId, token } });
}
