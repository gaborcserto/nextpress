import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  imageVariantConfig,
  type ImageVariantId,
} from "@nextpress/shared/media";

import { lockVariantLease } from "./media-variant-ownership.server";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

import type { VariantResult } from "./media-variants.server";

export type VariantLease = { mediaId: string; token: string };
export type VariantSource = { mime: string; sourceKey: string; bytes: Buffer };
export type PreviousVariant = { key: string; sourceKey: string };
export type GeneratedVariant = Extract<VariantResult, { status: "generated" }>;

export function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
}

/** Remove the superseded row only while the source row and this run's lease still match. */
export async function retirePreviousVariant(
  lease: VariantLease,
  source: VariantSource,
  variantId: ImageVariantId,
  previous: PreviousVariant,
) {
  return prisma.$transaction(async (tx) => {
    if (!(await sourceAndLeaseMatch(tx, lease, source))) {
      return false;
    }

    const deleted = await tx.mediaVariant.deleteMany({
      where: {
        mediaId: lease.mediaId,
        variant: variantId,
        version: imageVariantConfig.version,
        sourceKey: previous.sourceKey,
        key: previous.key,
      },
    });

    return deleted.count === 1;
  });
}

/** Insert the new row, or replace the superseded one, under the same source and lease checks. */
export async function saveGeneratedVariant(input: {
  lease: VariantLease;
  source: VariantSource;
  result: GeneratedVariant;
  key: string;
  previous: PreviousVariant | undefined;
}) {
  const { lease, source, result, key, previous } = input;

  return prisma.$transaction(async (tx) => {
    if (!(await sourceAndLeaseMatch(tx, lease, source))) {
      return false;
    }

    const data = {
      mediaId: lease.mediaId,
      variant: result.id,
      version: result.version,
      sourceKey: source.sourceKey,
      key,
      width: result.width,
      height: result.height,
      format: result.format,
      mime: result.mime,
      size: result.size,
    };

    if (previous) {
      const updated = await tx.mediaVariant.updateMany({
        where: {
          mediaId: lease.mediaId,
          variant: result.id,
          version: result.version,
          sourceKey: previous.sourceKey,
          key: previous.key,
        },
        data,
      });

      return updated.count === 1;
    }

    await tx.mediaVariant.create({ data });

    return true;
  });
}

/** After an ambiguous commit error, the stored row decides whether this derivative was persisted. */
export async function committedAsExpected(
  lease: VariantLease,
  source: VariantSource,
  result: { id: ImageVariantId; version: number },
  key: string,
) {
  try {
    const committed = await prisma.mediaVariant.findUnique({ where: { key } });

    return (
      committed?.mediaId === lease.mediaId &&
      committed.variant === result.id &&
      committed.version === result.version &&
      committed.sourceKey === source.sourceKey
    );
  } catch {
    // Preserve the file when the database cannot establish the outcome.
    return false;
  }
}

async function sourceAndLeaseMatch(
  tx: Prisma.TransactionClient,
  lease: VariantLease,
  source: VariantSource,
) {
  const rows = await tx.$queryRaw<
    { key: string | null; mime: string }[]
  >`SELECT key, mime FROM "Media" WHERE id = ${lease.mediaId} FOR UPDATE`;

  return (
    rows[0]?.key === source.sourceKey &&
    rows[0]?.mime === source.mime &&
    (await lockVariantLease(tx, lease.mediaId, lease.token))
  );
}
