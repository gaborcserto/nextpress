import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  imageVariantConfig,
  ImageVariantIdSchema,
  maxStoredMediaBytes,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";

import {
  createDerivativeKey,
  derivativeStorage,
  mediaStorage,
} from "./media-storage.server";
import {
  acquireVariantLease,
  lockVariantLease,
  registerVariantAttemptFile,
  releaseVariantLease,
} from "./media-variant-ownership.server";
import { validateStoredVariant } from "./media-variant-validation.server";
import {
  ImageVariantError,
  processImageVariants,
} from "./media-variants.server";

import type { ImageVariantId } from "@nextpress/shared/media";

type LifecycleItem = {
  id: ImageVariantId;
  status: "reused" | "generated" | "skipped" | "failed";
  reason?: string;
};
type LifecycleResult = {
  status:
    | "complete"
    | "partial"
    | "missing_media"
    | "invalid_source"
    | "busy"
    | "source_changed"
    | "storage_error"
    | "database_error";
  items: LifecycleItem[];
};

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
}

export async function generateMediaVariants(
  mediaId: string,
): Promise<LifecycleResult> {
  let lease: Awaited<ReturnType<typeof acquireVariantLease>>;

  try {
    lease = await acquireVariantLease(mediaId);
  } catch {
    return { status: "database_error", items: [] };
  }

  if (lease.status !== "acquired") {
    return { status: lease.status, items: [] };
  }

  let result: LifecycleResult;

  try {
    result = await generateOwnedVariants(mediaId, lease.token);
  } finally {
    try {
      await releaseVariantLease(mediaId, lease.token);
    } catch {
      // The database-clock expiry eventually releases an unresponsive owner.
    }
  }

  return result;
}

async function generateOwnedVariants(
  mediaId: string,
  token: string,
): Promise<LifecycleResult> {
  const items: LifecycleItem[] = [];
  let media: { key: string | null; mime: string; size: number | null } | null;

  try {
    media = await prisma.media.findUnique({
      where: { id: mediaId },
      select: { key: true, mime: true, size: true },
    });
  } catch {
    return { status: "database_error", items };
  }

  if (!media) {
    return { status: "missing_media", items };
  }

  if (!media.key || !MediaInputMimeSchema.safeParse(media.mime).success) {
    return { status: "invalid_source", items };
  }

  const sourceKey = media.key;
  let source: Buffer;

  try {
    const storedSource = await mediaStorage.readBounded(
      sourceKey,
      maxStoredMediaBytes,
    );

    if (
      !storedSource ||
      (media.size !== null && storedSource.byteLength !== media.size)
    ) {
      return { status: "invalid_source", items };
    }

    source = storedSource;
  } catch (error) {
    return {
      status:
        errorCode(error) === "ENOENT" ? "invalid_source" : "storage_error",
      items,
    };
  }

  let existing: Awaited<ReturnType<typeof prisma.mediaVariant.findMany>>;

  try {
    existing = await prisma.mediaVariant.findMany({
      where: { mediaId, version: imageVariantConfig.version },
    });
  } catch {
    return { status: "database_error", items };
  }

  const requested = new Set<ImageVariantId>(ImageVariantIdSchema.options);
  const replacements = new Map<
    ImageVariantId,
    { key: string; sourceKey: string }
  >();

  for (const variant of existing) {
    const id = ImageVariantIdSchema.safeParse(variant.variant);

    if (!id.success) {
      continue;
    }

    if (variant.sourceKey !== sourceKey) {
      replacements.set(id.data, {
        key: variant.key,
        sourceKey: variant.sourceKey,
      });

      continue;
    }

    try {
      const validation = await validateStoredVariant({
        ...variant,
        variant: id.data,
      });

      if (validation === "busy") {
        return { status: "busy", items };
      }

      if (validation === "storage_error") {
        return { status: "storage_error", items };
      }

      if (validation === "valid") {
        requested.delete(id.data);
        items.push({ id: id.data, status: "reused" });
      } else {
        replacements.set(id.data, {
          key: variant.key,
          sourceKey: variant.sourceKey,
        });
      }
    } catch {
      return { status: "storage_error", items };
    }
  }

  if (!requested.size) {
    return { status: "complete", items };
  }

  let sourceChanged = false;

  try {
    await processImageVariants(
      source,
      media.mime,
      async (result) => {
        if (result.status !== "generated") {
          const previous = replacements.get(result.id);

          if (previous) {
            try {
              const retired = await prisma.$transaction(async (tx) => {
                const rows = await tx.$queryRaw<
                  { key: string | null; mime: string }[]
                >`SELECT key, mime FROM "Media" WHERE id = ${mediaId} FOR UPDATE`;

                if (
                  rows[0]?.key !== sourceKey ||
                  rows[0]?.mime !== media.mime ||
                  !(await lockVariantLease(tx, mediaId, token))
                ) {
                  return false;
                }

                const deleted = await tx.mediaVariant.deleteMany({
                  where: {
                    mediaId,
                    variant: result.id,
                    version: imageVariantConfig.version,
                    sourceKey: previous.sourceKey,
                    key: previous.key,
                  },
                });

                return deleted.count === 1;
              });

              if (!retired) {
                sourceChanged = true;
                items.push({
                  id: result.id,
                  status: "failed",
                  reason: "source_changed",
                });

                return;
              }
            } catch {
              items.push({
                id: result.id,
                status: "failed",
                reason: "database_error",
              });

              return;
            }
          }

          items.push({
            id: result.id,
            status: result.status,
            reason: result.reason,
          });

          return;
        }

        const key = createDerivativeKey(
          mediaId,
          sourceKey,
          result.id,
          result.version,
        );

        try {
          if (
            !(await registerVariantAttemptFile(
              mediaId,
              sourceKey,
              media.mime,
              token,
              key,
            ))
          ) {
            sourceChanged = true;
            items.push({
              id: result.id,
              status: "failed",
              reason: "ownership_lost",
            });

            return;
          }
        } catch {
          items.push({
            id: result.id,
            status: "failed",
            reason: "ownership_unknown",
          });

          return;
        }

        try {
          await derivativeStorage.put(key, result.data);
        } catch {
          // A destination collision or ambiguous publication needs reconciliation.

          items.push({
            id: result.id,
            status: "failed",
            reason: "storage_error",
          });

          return;
        }

        try {
          const saved = await prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<
              { key: string | null; mime: string }[]
            >`SELECT key, mime FROM "Media" WHERE id = ${mediaId} FOR UPDATE`;

            if (
              rows[0]?.key !== sourceKey ||
              rows[0]?.mime !== media.mime ||
              !(await lockVariantLease(tx, mediaId, token))
            ) {
              return false;
            }

            const data = {
              mediaId,
              variant: result.id,
              version: result.version,
              sourceKey,
              key,
              width: result.width,
              height: result.height,
              format: result.format,
              mime: result.mime,
              size: result.size,
            };
            const previous = replacements.get(result.id);

            if (previous) {
              const updated = await tx.mediaVariant.updateMany({
                where: {
                  mediaId,
                  variant: result.id,
                  version: result.version,
                  sourceKey: previous.sourceKey,
                  key: previous.key,
                },
                data,
              });

              if (updated.count !== 1) {
                return false;
              }
            } else {
              await tx.mediaVariant.create({ data });
            }

            return true;
          });

          if (!saved) {
            sourceChanged = true;
            await derivativeStorage.remove(key);
            items.push({
              id: result.id,
              status: "failed",
              reason: "source_changed",
            });

            return;
          }

          items.push({ id: result.id, status: "generated" });
        } catch (error) {
          // A uniqueness rejection is definitive; all other commit errors may be ambiguous.
          if (errorCode(error) === "P2002") {
            // Another row may already refer to this key; reconciliation must check it.
            items.push({
              id: result.id,
              status: "failed",
              reason: "duplicate",
            });
          } else {
            try {
              const committed = await prisma.mediaVariant.findUnique({
                where: { key },
              });

              if (
                committed?.mediaId === mediaId &&
                committed.variant === result.id &&
                committed.version === result.version &&
                committed.sourceKey === sourceKey
              ) {
                items.push({ id: result.id, status: "generated" });

                return;
              }
            } catch {
              // Preserve the file when the database cannot establish the outcome.
            }

            items.push({
              id: result.id,
              status: "failed",
              reason: "persistence_unknown",
            });
          }
        }
      },
      requested,
    );
  } catch (error) {
    if (error instanceof ImageVariantError) {
      return {
        status: error.code === "busy" ? "busy" : "invalid_source",
        items,
      };
    }

    return { status: "database_error", items };
  }

  return {
    status: sourceChanged
      ? "source_changed"
      : items.some((item) => item.status === "failed")
        ? "partial"
        : "complete",
    items,
  };
}
