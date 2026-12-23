import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { imageVariantConfig } from "@nextpress/shared/media";

import { derivativeStorage } from "./media-storage.server";

type MetadataItem = {
  key: string;
  status:
    | "valid"
    | "active"
    | "retired"
    | "changed"
    | "database_error"
    | "storage_error";
};

type VariantRow = { key: string; mediaId: string };

/** Each batch checks derivative rows in key order; the cursor resumes after the last reported key. */
export async function reconcileVariantMetadata(
  options: { batchSize?: number; cursor?: string } = {},
) {
  const batchSize = options.batchSize ?? 50;

  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 200) {
    throw new RangeError("Invalid reconciliation batch size");
  }

  const variants = await loadVariantBatch(options.cursor, batchSize);

  if (!variants) {
    return {
      status: "database_error" as const,
      items: [],
      nextCursor: options.cursor ?? null,
    };
  }

  const page = variants.slice(0, batchSize);
  const items: MetadataItem[] = [];

  for (const variant of page) {
    items.push(await reconcileVariant(variant));
  }

  return {
    status: "complete" as const,
    items,
    nextCursor: variants.length > batchSize ? page[page.length - 1].key : null,
  };
}

async function loadVariantBatch(
  cursor: string | undefined,
  batchSize: number,
): Promise<VariantRow[] | null> {
  try {
    return await prisma.mediaVariant.findMany({
      where: cursor ? { key: { gt: cursor } } : undefined,
      orderBy: { key: "asc" },
      take: batchSize + 1,
      select: { key: true, mediaId: true },
    });
  } catch {
    return null;
  }
}

async function reconcileVariant(variant: VariantRow): Promise<MetadataItem> {
  let exists: boolean;

  try {
    exists = await derivativeStorage.exists(variant.key);
  } catch {
    return { key: variant.key, status: "storage_error" };
  }

  try {
    return {
      key: variant.key,
      status: await decideVariantMetadata(variant, exists),
    };
  } catch {
    // The commit may have succeeded. Never remove bytes on this result.
    return { key: variant.key, status: "database_error" };
  }
}

/** A row is retired only when its parent source has moved on, and never while a lease is active. */
function decideVariantMetadata(variant: VariantRow, exists: boolean) {
  return prisma.$transaction(async (tx) => {
    const parents = await tx.$queryRaw<{ key: string | null }[]>`
      SELECT key FROM "Media" WHERE id = ${variant.mediaId} FOR UPDATE`;

    const active = await tx.$queryRaw<{ token: string }[]>`
      SELECT token FROM "MediaVariantLease"
      WHERE "mediaId" = ${variant.mediaId}
        AND "expiresAt" > timezone('UTC', clock_timestamp())
      FOR UPDATE`;

    if (active.length) {
      return "active" as const;
    }

    const current = await tx.mediaVariant.findUnique({
      where: { key: variant.key },
    });

    if (!current || current.mediaId !== variant.mediaId || !parents.length) {
      return "changed" as const;
    }

    if (
      exists &&
      current.version === imageVariantConfig.version &&
      current.sourceKey === parents[0].key
    ) {
      return "valid" as const;
    }

    const deleted = await tx.mediaVariant.deleteMany({
      where: {
        key: variant.key,
        mediaId: variant.mediaId,
        sourceKey: current.sourceKey,
        version: current.version,
      },
    });

    return deleted.count === 1 ? ("retired" as const) : ("changed" as const);
  });
}
