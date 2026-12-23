import "server-only";

import { prisma } from "@nextpress/db/src/client";

import { derivativeStorage } from "./media-storage.server";

const defaultBatchSize = 50;
const maximumBatchSize = 200;

type ReconciliationItem = {
  key: string;
  status:
    | "active"
    | "referenced"
    | "cleaned"
    | "database_error"
    | "storage_error";
};

type ReconciliationResult = {
  status: "complete" | "database_error";
  items: ReconciliationItem[];
  nextCursor: string | null;
};

type AttemptRow = { key: string; mediaId: string; token: string };

/** Each batch reconciles attempt files in key order; the cursor resumes after the last reported key. */
export async function reconcileVariantAttempts(
  options: {
    batchSize?: number;
    cursor?: string;
  } = {},
): Promise<ReconciliationResult> {
  const batchSize = options.batchSize ?? defaultBatchSize;

  if (
    !Number.isSafeInteger(batchSize) ||
    batchSize < 1 ||
    batchSize > maximumBatchSize
  ) {
    throw new RangeError("Invalid reconciliation batch size");
  }

  const attempts = await loadAttemptBatch(options.cursor, batchSize);

  if (!attempts) {
    return {
      status: "database_error",
      items: [],
      nextCursor: options.cursor ?? null,
    };
  }

  const page = attempts.slice(0, batchSize);
  const items: ReconciliationItem[] = [];

  for (const attempt of page) {
    items.push(await reconcileAttempt(attempt));
  }

  return {
    status: "complete",
    items,
    nextCursor: attempts.length > batchSize ? page[page.length - 1].key : null,
  };
}

async function loadAttemptBatch(
  cursor: string | undefined,
  batchSize: number,
): Promise<AttemptRow[] | null> {
  try {
    return await prisma.mediaVariantAttemptFile.findMany({
      where: cursor ? { key: { gt: cursor } } : undefined,
      orderBy: { key: "asc" },
      take: batchSize + 1,
      select: { key: true, mediaId: true, token: true },
    });
  } catch {
    return null;
  }
}

async function reconcileAttempt(
  attempt: AttemptRow,
): Promise<ReconciliationItem> {
  let decision: "active" | "referenced" | "clean";

  try {
    decision = await decideAttempt(attempt);
  } catch {
    return { key: attempt.key, status: "database_error" };
  }

  if (decision !== "clean") {
    return { key: attempt.key, status: decision };
  }

  try {
    await derivativeStorage.removeTemporary(attempt.key);
    await derivativeStorage.remove(attempt.key);

    return { key: attempt.key, status: "cleaned" };
  } catch {
    return { key: attempt.key, status: "storage_error" };
  }
}

/** A file is kept while its owner lease is live or a derivative row already references it. */
function decideAttempt(attempt: AttemptRow) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Media" WHERE id = ${attempt.mediaId} FOR UPDATE`;

    const leases = await tx.$queryRaw<{ token: string }[]>`
      SELECT token FROM "MediaVariantLease"
      WHERE "mediaId" = ${attempt.mediaId}
        AND token = ${attempt.token}
        AND "expiresAt" > timezone('UTC', clock_timestamp())
      FOR UPDATE`;

    if (leases.length) {
      return "active" as const;
    }

    const referenced = await tx.mediaVariant.findUnique({
      where: { key: attempt.key },
      select: { key: true },
    });

    return referenced ? ("referenced" as const) : ("clean" as const);
  });
}
