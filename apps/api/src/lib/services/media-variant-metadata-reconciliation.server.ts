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

export async function reconcileVariantMetadata(
  options: { batchSize?: number; cursor?: string } = {},
) {
  const batchSize = options.batchSize ?? 50;

  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 200) {
    throw new RangeError("Invalid reconciliation batch size");
  }

  let variants: { key: string; mediaId: string }[];

  try {
    variants = await prisma.mediaVariant.findMany({
      where: options.cursor ? { key: { gt: options.cursor } } : undefined,
      orderBy: { key: "asc" },
      take: batchSize + 1,
      select: { key: true, mediaId: true },
    });
  } catch {
    return {
      status: "database_error" as const,
      items: [],
      nextCursor: options.cursor ?? null,
    };
  }

  const page = variants.slice(0, batchSize);
  const items: MetadataItem[] = [];

  for (const variant of page) {
    let exists: boolean;

    try {
      exists = await derivativeStorage.exists(variant.key);
    } catch {
      items.push({ key: variant.key, status: "storage_error" });
      continue;
    }

    try {
      const status = await prisma.$transaction(async (tx) => {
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

        if (
          !current ||
          current.mediaId !== variant.mediaId ||
          !parents.length
        ) {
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

        return deleted.count === 1
          ? ("retired" as const)
          : ("changed" as const);
      });

      items.push({ key: variant.key, status });
    } catch {
      // The commit may have succeeded. Never remove bytes on this result.
      items.push({ key: variant.key, status: "database_error" });
    }
  }

  return {
    status: "complete" as const,
    items,
    nextCursor: variants.length > batchSize ? page[page.length - 1].key : null,
  };
}
