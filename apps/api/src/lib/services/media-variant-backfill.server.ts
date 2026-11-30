import "server-only";

import { prisma } from "@nextpress/db/src/client";
import { MediaIdSchema, MediaInputMimeSchema } from "@nextpress/shared/media";

import { generateMediaVariants } from "./media-variant-lifecycle.server";

const defaultBatchSize = 25;
const maximumBatchSize = 100;
const defaultMaximumItems = 25;
const maximumItemsPerRun = 250;

type BackfillOutcome =
  | "successful"
  | "skipped"
  | "retryable"
  | "unsupported"
  | "failed";

type BackfillCounts = Record<BackfillOutcome, number>;

type BackfillProgress = {
  scanned: number;
  outcome: BackfillOutcome;
  cursor: string;
};

type BackfillResult = {
  status: "complete" | "limited" | "interrupted" | "database_error";
  scanned: number;
  counts: BackfillCounts;
  nextCursor: string | null;
  retryCursor: string | null;
};

export async function runMediaVariantBackfill(
  options: {
    batchSize?: number;
    maxItems?: number;
    cursor?: string;
    shouldStop?: () => boolean;
    onProgress?: (progress: BackfillProgress) => void;
  } = {},
): Promise<BackfillResult> {
  const batchSize = options.batchSize ?? defaultBatchSize;
  const maxItems = options.maxItems ?? defaultMaximumItems;

  if (
    !Number.isSafeInteger(batchSize) ||
    batchSize < 1 ||
    batchSize > maximumBatchSize
  ) {
    throw new RangeError("Invalid media backfill batch size");
  }

  if (
    !Number.isSafeInteger(maxItems) ||
    maxItems < 1 ||
    maxItems > maximumItemsPerRun
  ) {
    throw new RangeError("Invalid media backfill execution limit");
  }

  if (options.cursor && !MediaIdSchema.safeParse(options.cursor).success) {
    throw new TypeError("Invalid media backfill cursor");
  }

  const counts: BackfillCounts = {
    successful: 0,
    skipped: 0,
    retryable: 0,
    unsupported: 0,
    failed: 0,
  };
  let scanned = 0;
  let cursor = options.cursor ?? null;
  let retryCursor: string | null = null;
  let retryRecorded = false;

  while (scanned < maxItems) {
    if (options.shouldStop?.()) {
      return {
        status: "interrupted",
        scanned,
        counts,
        nextCursor: cursor,
        retryCursor,
      };
    }

    const pageSize = Math.min(batchSize, maxItems - scanned);
    let rows: {
      id: string;
      key: string | null;
      mime: string;
    }[];

    try {
      rows = await prisma.media.findMany({
        where: cursor ? { id: { gt: cursor } } : undefined,
        orderBy: { id: "asc" },
        take: pageSize + 1,
        select: { id: true, key: true, mime: true },
      });
    } catch {
      return {
        status: "database_error",
        scanned,
        counts,
        nextCursor: cursor,
        retryCursor: retryRecorded ? retryCursor : cursor,
      };
    }

    const page = rows.slice(0, pageSize);

    if (!page.length) {
      return {
        status: "complete",
        scanned,
        counts,
        nextCursor: null,
        retryCursor,
      };
    }

    for (const media of page) {
      if (options.shouldStop?.()) {
        return {
          status: "interrupted",
          scanned,
          counts,
          nextCursor: cursor,
          retryCursor,
        };
      }

      const previousCursor = cursor;
      cursor = media.id;
      scanned++;

      let outcome: BackfillOutcome;

      if (!media.key || !MediaInputMimeSchema.safeParse(media.mime).success) {
        outcome = "skipped";
      } else {
        try {
          const result = await generateMediaVariants(media.id);

          switch (result.status) {
            case "complete":
              outcome = "successful";
              break;
            case "missing_media":
              outcome = "skipped";
              break;
            case "invalid_source":
              outcome = "unsupported";
              break;
            case "busy":
            case "partial":
            case "source_changed":
            case "storage_error":
            case "database_error":
              outcome = "retryable";
              break;
          }
        } catch {
          outcome = "failed";
        }
      }

      counts[outcome]++;

      if ((outcome === "retryable" || outcome === "failed") && !retryRecorded) {
        retryCursor = previousCursor;
        retryRecorded = true;
      }

      options.onProgress?.({ scanned, outcome, cursor });
    }

    const hasMore = rows.length > page.length;

    if (options.shouldStop?.()) {
      return {
        status: "interrupted",
        scanned,
        counts,
        nextCursor: hasMore ? cursor : null,
        retryCursor,
      };
    }

    if (!hasMore) {
      return {
        status: "complete",
        scanned,
        counts,
        nextCursor: null,
        retryCursor,
      };
    }

    if (scanned >= maxItems) {
      return {
        status: "limited",
        scanned,
        counts,
        nextCursor: cursor,
        retryCursor,
      };
    }
  }

  return {
    status: "limited",
    scanned,
    counts,
    nextCursor: cursor,
    retryCursor,
  };
}
