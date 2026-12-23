import { registerHooks } from "node:module";

import {
  encodeMediaVariantBackfillCursor,
  parseMediaVariantBackfillArgs,
  type MediaVariantBackfillOptions,
} from "../src/lib/services/media-variant-backfill-options";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      specifier === "server-only"
        ? "next/dist/compiled/server-only/empty.js"
        : specifier,
      context,
    );
  },
});

async function main() {
  const options = parseOptions();

  if (!options) {
    return;
  }

  try {
    await verifyBackfillTarget(options);
    await runBackfill(options);
  } catch (error) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      /^BACKFILL_[A-Z_]+$/.test(error.code)
        ? error.code
        : "BACKFILL_PREFLIGHT_FAILED";
    console.error(`MEDIA_VARIANT_BACKFILL_FAILED: ${code}`);
    process.exitCode = 1;
  } finally {
    const client = await import("@nextpress/db/src/client").catch(() => null);
    await client?.prisma.$disconnect();
  }
}

// Returns undefined after reporting invalid confirmations, which the caller treats as a refusal.
function parseOptions() {
  try {
    return parseMediaVariantBackfillArgs(process.argv.slice(2));
  } catch {
    console.error(
      "MEDIA_VARIANT_BACKFILL_INVALID_OPTIONS: require explicit --target-database and --target-cluster confirmations matching the configured target",
    );
    process.exitCode = 64;

    return undefined;
  }
}

// Confirms the database identity, the privileges and the storage target before any mutation.
async function verifyBackfillTarget(options: MediaVariantBackfillOptions) {
  const storageTarget = process.env.MEDIA_STORAGE_ROOT?.trim()
    ? "MEDIA_STORAGE_ROOT"
    : "API workspace .media";
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");

  if (!databaseUrl.hostname || !databaseUrl.pathname.slice(1)) {
    throw new Error("BACKFILL_IDENTITY_REQUIRED");
  }

  process.env.NEXTPRESS_BACKFILL_DATABASE_NAME = options.targetDatabase;
  process.env.NEXTPRESS_BACKFILL_CLUSTER_ID = options.targetCluster;
  process.env.NEXTPRESS_BACKFILL_DATABASE_ROLE =
    process.env.NEXTPRESS_BACKFILL_DATABASE_ROLE || databaseUrl.username;

  const { prisma } = await import("@nextpress/db/src/client");
  const { verifyBackfillDatabase } =
    await import("../src/lib/services/legacy-backfill/legacy-backfill-identity.server");
  const { verifyMediaVariantBackfillPrivileges } =
    await import("../src/lib/services/media-variant-backfill-identity.server");
  const { validateMediaStorageConfiguration } =
    await import("../src/lib/services/media-storage.server");

  validateMediaStorageConfiguration();
  await verifyBackfillDatabase(prisma);
  await verifyMediaVariantBackfillPrivileges(prisma);

  console.log(
    JSON.stringify({
      event: "media_variant_backfill_target_verified",
      database: options.targetDatabase,
      cluster: options.targetCluster,
      role: process.env.NEXTPRESS_BACKFILL_DATABASE_ROLE,
      storageTarget,
    }),
  );
}

// Runs the batches, stopping at the next batch boundary after an interrupt.
async function runBackfill(options: MediaVariantBackfillOptions) {
  const { runMediaVariantBackfill } =
    await import("../src/lib/services/media-variant-backfill.server");
  const interruption = watchInterrupts();

  try {
    const result = await runMediaVariantBackfill({
      batchSize: options.batchSize,
      maxItems: options.maxItems,
      cursor: options.cursor,
      shouldStop: () => interruption.signal() !== undefined,
      onProgress: ({ scanned, outcome, cursor }) => {
        console.log(
          JSON.stringify({
            event: "media_variant_backfill_progress",
            scanned,
            outcome,
            cursor: encodeMediaVariantBackfillCursor(cursor),
          }),
        );
      },
    });

    const interruptedBy = interruption.signal();

    console.log(
      JSON.stringify({
        event: "media_variant_backfill_complete",
        ...result,
        nextCursor: encodeMediaVariantBackfillCursor(result.nextCursor),
        retryCursor: encodeMediaVariantBackfillCursor(result.retryCursor),
        interruptedBy,
      }),
    );

    if (interruptedBy) {
      process.exitCode = interruptedBy === "SIGINT" ? 130 : 143;
    } else if (result.status === "database_error" || result.counts.failed > 0) {
      process.exitCode = 1;
    } else if (result.counts.retryable > 0) {
      process.exitCode = 2;
    }
  } finally {
    interruption.close();
  }
}

// The first interrupt is recorded and honored at a batch boundary; the listeners are removed afterwards.
function watchInterrupts() {
  let interruptedBy: NodeJS.Signals | undefined;

  const stop = (signal: NodeJS.Signals) => {
    interruptedBy ??= signal;
  };

  const onInterrupt = () => stop("SIGINT");

  const onTerminate = () => stop("SIGTERM");

  process.once("SIGINT", onInterrupt);
  process.once("SIGTERM", onTerminate);

  return {
    signal: () => interruptedBy,
    close() {
      process.off("SIGINT", onInterrupt);
      process.off("SIGTERM", onTerminate);
    },
  };
}

main().catch(() => {
  console.error("MEDIA_VARIANT_BACKFILL_FAILED: unexpected");
  process.exitCode = 1;
});
