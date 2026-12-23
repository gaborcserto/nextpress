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
  committedAsExpected,
  errorCode,
  retirePreviousVariant,
  saveGeneratedVariant,
  type GeneratedVariant,
  type PreviousVariant,
  type VariantLease,
  type VariantSource,
} from "./media-variant-commit.server";
import {
  acquireVariantLease,
  registerVariantAttemptFile,
  releaseVariantLease,
} from "./media-variant-ownership.server";
import { validateStoredVariant } from "./media-variant-validation.server";
import {
  ImageVariantError,
  processImageVariants,
  type VariantResult,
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

type SourceLoad =
  | { status: "ready"; source: VariantSource }
  | { status: Exclude<LifecycleResult["status"], "complete" | "partial"> };

/** Mutable state for one generation run; every step appends to the same item list in order. */
type VariantRun = {
  lease: VariantLease;
  source: VariantSource;
  items: LifecycleItem[];
  requested: Set<ImageVariantId>;
  replacements: Map<ImageVariantId, PreviousVariant>;
  sourceChanged: boolean;
};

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
    result = await generateOwnedVariants({ mediaId, token: lease.token });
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
  lease: VariantLease,
): Promise<LifecycleResult> {
  const items: LifecycleItem[] = [];
  const loaded = await loadVariantSource(lease.mediaId);

  if (loaded.status !== "ready") {
    return { status: loaded.status, items };
  }

  const existing = await findCurrentVariants(lease.mediaId);

  if (!existing) {
    return { status: "database_error", items };
  }

  const run: VariantRun = {
    lease,
    source: loaded.source,
    items,
    requested: new Set<ImageVariantId>(ImageVariantIdSchema.options),
    replacements: new Map(),
    sourceChanged: false,
  };
  const blocked = await reuseValidVariants(run, existing);

  if (blocked) {
    return { status: blocked, items };
  }

  if (!run.requested.size) {
    return { status: "complete", items };
  }

  try {
    await processImageVariants(
      run.source.bytes,
      run.source.mime,
      (result) => handleVariantResult(run, result),
      run.requested,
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

  return { status: finalRunStatus(run), items };
}

function finalRunStatus(run: VariantRun): LifecycleResult["status"] {
  if (run.sourceChanged) {
    return "source_changed";
  }

  return run.items.some((item) => item.status === "failed")
    ? "partial"
    : "complete";
}

/** The source must still match the database row and its recorded size before any derivative is trusted. */
async function loadVariantSource(mediaId: string): Promise<SourceLoad> {
  let media: { key: string | null; mime: string; size: number | null } | null;

  try {
    media = await prisma.media.findUnique({
      where: { id: mediaId },
      select: { key: true, mime: true, size: true },
    });
  } catch {
    return { status: "database_error" };
  }

  if (!media) {
    return { status: "missing_media" };
  }

  if (!media.key || !MediaInputMimeSchema.safeParse(media.mime).success) {
    return { status: "invalid_source" };
  }

  const sourceKey = media.key;

  try {
    const bytes = await mediaStorage.readBounded(
      sourceKey,
      maxStoredMediaBytes,
    );

    if (!bytes || (media.size !== null && bytes.byteLength !== media.size)) {
      return { status: "invalid_source" };
    }

    return {
      status: "ready",
      source: { mime: media.mime, sourceKey, bytes },
    };
  } catch (error) {
    return {
      status:
        errorCode(error) === "ENOENT" ? "invalid_source" : "storage_error",
    };
  }
}

async function findCurrentVariants(mediaId: string) {
  try {
    return await prisma.mediaVariant.findMany({
      where: { mediaId, version: imageVariantConfig.version },
    });
  } catch {
    return null;
  }
}

/**
 * Keep stored derivatives whose bytes still validate; everything else is
 * requested again, and rows built from an older source are scheduled for replacement.
 */
async function reuseValidVariants(
  run: VariantRun,
  existing: NonNullable<Awaited<ReturnType<typeof findCurrentVariants>>>,
): Promise<"busy" | "storage_error" | null> {
  for (const variant of existing) {
    const id = ImageVariantIdSchema.safeParse(variant.variant);

    if (!id.success) {
      continue;
    }

    if (variant.sourceKey !== run.source.sourceKey) {
      run.replacements.set(id.data, {
        key: variant.key,
        sourceKey: variant.sourceKey,
      });

      continue;
    }

    const validation = await validateStoredVariantSafely({
      ...variant,
      variant: id.data,
    });

    if (validation === "storage_error" || validation === "busy") {
      return validation;
    }

    if (validation === "valid") {
      run.requested.delete(id.data);
      run.items.push({ id: id.data, status: "reused" });
    } else {
      run.replacements.set(id.data, {
        key: variant.key,
        sourceKey: variant.sourceKey,
      });
    }
  }

  return null;
}

async function validateStoredVariantSafely(
  variant: Parameters<typeof validateStoredVariant>[0],
) {
  try {
    return await validateStoredVariant(variant);
  } catch {
    return "storage_error" as const;
  }
}

async function handleVariantResult(run: VariantRun, result: VariantResult) {
  if (result.status === "generated") {
    await persistGeneratedResult(run, result);

    return;
  }

  const previous = run.replacements.get(result.id);

  if (previous) {
    try {
      const retired = await retirePreviousVariant(
        run.lease,
        run.source,
        result.id,
        previous,
      );

      if (!retired) {
        run.sourceChanged = true;
        run.items.push({
          id: result.id,
          status: "failed",
          reason: "source_changed",
        });

        return;
      }
    } catch {
      run.items.push({
        id: result.id,
        status: "failed",
        reason: "database_error",
      });

      return;
    }
  }

  run.items.push({
    id: result.id,
    status: result.status,
    reason: result.reason,
  });
}

async function persistGeneratedResult(
  run: VariantRun,
  result: GeneratedVariant,
) {
  const key = createDerivativeKey(
    run.lease.mediaId,
    run.source.sourceKey,
    result.id,
    result.version,
  );

  if (!(await claimAndStoreDerivative(run, result, key))) {
    return;
  }

  try {
    const saved = await saveGeneratedVariant({
      lease: run.lease,
      source: run.source,
      result,
      key,
      previous: run.replacements.get(result.id),
    });

    if (!saved) {
      run.sourceChanged = true;
      await derivativeStorage.remove(key);
      run.items.push({
        id: result.id,
        status: "failed",
        reason: "source_changed",
      });

      return;
    }

    run.items.push({ id: result.id, status: "generated" });
  } catch (error) {
    // A uniqueness rejection is definitive; other commit errors may be ambiguous.
    if (errorCode(error) === "P2002") {
      // Another row may already refer to this key; reconciliation must check it.
      run.items.push({ id: result.id, status: "failed", reason: "duplicate" });

      return;
    }

    const committed = await committedAsExpected(
      run.lease,
      run.source,
      result,
      key,
    );

    run.items.push(
      committed
        ? { id: result.id, status: "generated" }
        : { id: result.id, status: "failed", reason: "persistence_unknown" },
    );
  }
}

/** Register this run's ownership of the derivative key, then publish its bytes. */
async function claimAndStoreDerivative(
  run: VariantRun,
  result: GeneratedVariant,
  key: string,
): Promise<boolean> {
  try {
    if (
      !(await registerVariantAttemptFile({
        mediaId: run.lease.mediaId,
        sourceKey: run.source.sourceKey,
        mime: run.source.mime,
        token: run.lease.token,
        key,
      }))
    ) {
      run.sourceChanged = true;
      run.items.push({
        id: result.id,
        status: "failed",
        reason: "ownership_lost",
      });

      return false;
    }
  } catch {
    run.items.push({
      id: result.id,
      status: "failed",
      reason: "ownership_unknown",
    });

    return false;
  }

  try {
    await derivativeStorage.put(key, result.data);
  } catch {
    // A destination collision or ambiguous publication needs reconciliation.
    run.items.push({
      id: result.id,
      status: "failed",
      reason: "storage_error",
    });

    return false;
  }

  return true;
}
