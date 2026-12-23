import "server-only";

import { randomUUID } from "node:crypto";

import { ExecutePrivateReleasesSchema } from "@/lib/validation/private-release";
import { WorkingAggregateSchema } from "@/lib/validation/working-aggregate";

import { WorkingAggregateConflictError } from "./working-aggregate";
import {
  loadWorkingAggregate,
  saveWorkingAggregate,
} from "./working-aggregate-persistence.server";

import type { PrismaClient } from "@nextpress/db/generated/prisma/client";

const batchLimit = 20;
const executionBudgetMs = 30000;

type Candidate = { pageId: string; aggregate: unknown };
type Release = NonNullable<
  ReturnType<typeof WorkingAggregateSchema.parse>["release"]
>;
type ExecutionResult = {
  pageId: string;
  outcome: "executed" | "refused";
  code?: string;
};

/** No claims or leases: each release either commits with its receipt or remains due. */
export async function executeDuePrivateReleases(
  db: PrismaClient,
  input: unknown = {},
) {
  const { after } = ExecutePrivateReleasesSchema.parse(input);
  let nextCursor = after ?? null;
  const started = Date.now();
  const candidates = await loadDueCandidates(db, after);
  const results: ExecutionResult[] = [];

  for (const candidate of candidates) {
    if (Date.now() - started > executionBudgetMs) {
      break;
    }

    const release = WorkingAggregateSchema.parse(candidate.aggregate).release;

    if (!release) {
      continue;
    }

    nextCursor = {
      scheduledFor: release.scheduledFor,
      pageId: candidate.pageId,
    };

    const result = await executeRelease(db, candidate.pageId, release);

    if (result) {
      results.push(result);
    }
  }

  const mayHaveMore =
    candidates.length === batchLimit || results.length < candidates.length;

  return {
    results,
    nextCursor: mayHaveMore ? nextCursor : null,
    remainingMayExist: mayHaveMore,
  };
}

/** The latest committed draft of each page whose pending release is due, in schedule order. */
async function loadDueCandidates(
  db: PrismaClient,
  after: { pageId: string; scheduledFor: string } | undefined,
): Promise<Candidate[]> {
  return db.$transaction(
    (tx) => tx.$queryRaw<Candidate[]>`
    SELECT "pageId", aggregate FROM (
      SELECT DISTINCT ON ("pageId") "pageId", aggregate
      FROM "NPWorkingRevision" ORDER BY "pageId", version DESC
    ) latest WHERE aggregate->'release'->>'state' = 'PENDING'
      AND (aggregate->'release'->>'scheduledFor')::timestamptz <= now()
      AND (${after?.pageId ?? null}::text IS NULL OR
        (aggregate->'release'->>'scheduledFor', "pageId") >
        (${after?.scheduledFor ?? null}, ${after?.pageId ?? null}))
    ORDER BY aggregate->'release'->>'scheduledFor', "pageId" LIMIT 20`,
    { timeout: 5000 },
  );
}

/** Returns nothing when the stored release is no longer the one that is due; that page is left for its current state. */
async function executeRelease(
  db: PrismaClient,
  pageId: string,
  release: Release,
): Promise<ExecutionResult | null> {
  const actor = { id: release.actorId, role: release.actorRole };

  try {
    const current = await loadWorkingAggregate(db, pageId, actor);

    if (
      current.aggregate.release?.id !== release.id ||
      current.aggregate.release.state !== "PENDING"
    ) {
      return null;
    }

    await saveWorkingAggregate(
      db,
      {
        pageId,
        requestId: randomUUID(),
        operation: "EXECUTE",
        expectedDraftVersion: current.version,
        expectedSourceVersion: current.sourceVersion,
        edit: {
          expectedVersion: current.aggregate.baseVersion,
          expectedFingerprint: current.aggregate.baseFingerprint,
          patch: {},
        },
      },
      actor,
      { scheduledExecution: true },
    );

    return { pageId, outcome: "executed" };
  } catch (error) {
    return {
      pageId,
      outcome: "refused",
      code:
        error instanceof WorkingAggregateConflictError
          ? error.message
          : "EXECUTION_REFUSED",
    };
  }
}
