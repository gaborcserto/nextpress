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

type MediaRow = { id: string; key: string | null; mime: string };
type LifecycleStatus = Awaited<
  ReturnType<typeof generateMediaVariants>
>["status"];

/** Mutable state for one backfill run; a retry cursor is kept at the first item that did not finish. */
type BackfillState = {
  scanned: number;
  cursor: string | null;
  retryCursor: string | null;
  retryRecorded: boolean;
  counts: BackfillCounts;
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
  const { batchSize, maxItems } = backfillLimits(options);
  const state: BackfillState = {
    scanned: 0,
    cursor: options.cursor ?? null,
    retryCursor: null,
    retryRecorded: false,
    counts: {
      successful: 0,
      skipped: 0,
      retryable: 0,
      unsupported: 0,
      failed: 0,
    },
  };

  while (state.scanned < maxItems) {
    const result = await runNextPage(state, options, { batchSize, maxItems });

    if (result) {
      return result;
    }
  }

  return finish(state, "limited", state.cursor);
}

/** Process one page; returns the run result when the run must end, or undefined to continue. */
async function runNextPage(
  state: BackfillState,
  options: {
    shouldStop?: () => boolean;
    onProgress?: (progress: BackfillProgress) => void;
  },
  limits: { batchSize: number; maxItems: number },
): Promise<BackfillResult | undefined> {
  if (options.shouldStop?.()) {
    return finish(state, "interrupted", state.cursor);
  }

  const pageSize = Math.min(limits.batchSize, limits.maxItems - state.scanned);
  const rows = await loadMediaPage(state.cursor, pageSize);

  if (!rows) {
    return finish(
      state,
      "database_error",
      state.cursor,
      state.retryRecorded ? state.retryCursor : state.cursor,
    );
  }

  const page = rows.slice(0, pageSize);

  if (!page.length) {
    return finish(state, "complete", null);
  }

  for (const media of page) {
    if (options.shouldStop?.()) {
      return finish(state, "interrupted", state.cursor);
    }

    await runMediaItem(state, media, options.onProgress);
  }

  const hasMore = rows.length > page.length;

  if (options.shouldStop?.()) {
    return finish(state, "interrupted", hasMore ? state.cursor : null);
  }

  if (!hasMore) {
    return finish(state, "complete", null);
  }

  if (state.scanned >= limits.maxItems) {
    return finish(state, "limited", state.cursor);
  }

  return undefined;
}

function backfillLimits(options: {
  batchSize?: number;
  maxItems?: number;
  cursor?: string;
}) {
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

  return { batchSize, maxItems };
}

function finish(
  state: BackfillState,
  status: BackfillResult["status"],
  nextCursor: string | null,
  retryCursor: string | null = state.retryCursor,
): BackfillResult {
  return {
    status,
    scanned: state.scanned,
    counts: state.counts,
    nextCursor,
    retryCursor,
  };
}

async function loadMediaPage(cursor: string | null, pageSize: number) {
  try {
    return await prisma.media.findMany({
      where: cursor ? { id: { gt: cursor } } : undefined,
      orderBy: { id: "asc" },
      take: pageSize + 1,
      select: { id: true, key: true, mime: true },
    });
  } catch {
    return null;
  }
}

async function runMediaItem(
  state: BackfillState,
  media: MediaRow,
  onProgress: ((progress: BackfillProgress) => void) | undefined,
) {
  const previousCursor = state.cursor;
  const cursor = media.id;

  state.cursor = cursor;
  state.scanned++;

  const outcome = await backfillOutcome(media);
  state.counts[outcome]++;

  if (
    (outcome === "retryable" || outcome === "failed") &&
    !state.retryRecorded
  ) {
    state.retryCursor = previousCursor;
    state.retryRecorded = true;
  }

  onProgress?.({ scanned: state.scanned, outcome, cursor });
}

async function backfillOutcome(media: MediaRow): Promise<BackfillOutcome> {
  if (!media.key || !MediaInputMimeSchema.safeParse(media.mime).success) {
    return "skipped";
  }

  try {
    const result = await generateMediaVariants(media.id);

    return outcomeOfLifecycle(result.status);
  } catch {
    return "failed";
  }
}

function outcomeOfLifecycle(status: LifecycleStatus): BackfillOutcome {
  switch (status) {
    case "complete":
      return "successful";
    case "missing_media":
      return "skipped";
    case "invalid_source":
      return "unsupported";
    case "busy":
    case "partial":
    case "source_changed":
    case "storage_error":
    case "database_error":
      return "retryable";
  }
}
