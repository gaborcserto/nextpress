import "server-only";

import { z } from "zod";

import { WorkingAggregateSchema } from "@/lib/validation/working-aggregate";

import { mapEditorialReferenceEdges } from "./editorial-mapping";
import {
  BackfillConflictError,
  inspectLegacyPage,
} from "./legacy-backfill/legacy-backfill-planning.server";
import {
  assertWorkingAggregateBase,
  captureWorkingAggregate,
} from "./working-aggregate";

import type {
  Prisma,
  PrismaClient,
} from "@nextpress/db/generated/prisma/client";

const historyWindow = 100;

/** A read-only inventory, never enrollment or an assertion of deployment readiness. */
const inventoryOptionsSchema = z.strictObject({
  afterId: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(100).default(100),
});

type Source = Prisma.PageGetPayload<{
  include: { taxonomies: { include: { taxonomy: true } }; gallery: true };
}>;

/** Set to incomplete whenever a bounded read could not cover every row it was asked about. */
type Inventory = { complete: boolean; targetBudgetExceeded: boolean };

export async function reconcilePrivateDraftReadiness(
  db: PrismaClient,
  input: unknown = {},
) {
  const options = inventoryOptionsSchema.parse(input);

  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const cohort = await tx.page.findMany({
        where: options.afterId ? { id: { gt: options.afterId } } : {},
        take: options.limit + 1,
        include: { taxonomies: { include: { taxonomy: true } }, gallery: true },
        orderBy: { id: "asc" },
      });

      const sources = cohort.slice(0, options.limit);

      const [targetBudget] = await tx.$queryRaw<{ exceeded: boolean }[]>`
        SELECT EXISTS(SELECT 1 FROM "Media" OFFSET 10000 LIMIT 1)
          OR EXISTS(SELECT 1 FROM "Taxonomy" OFFSET 10000 LIMIT 1)
          OR EXISTS(SELECT 1 FROM "Page" OFFSET 10000 LIMIT 1)
          OR EXISTS(SELECT 1 FROM "User" OFFSET 10000 LIMIT 1) AS exceeded`;
      const inventory: Inventory = {
        complete: !options.afterId && cohort.length <= options.limit,
        targetBudgetExceeded: Boolean(targetBudget?.exceeded),
      };
      const records = [];

      for (const source of sources) {
        records.push(await inventorySource(tx, source, inventory));
      }

      return {
        records,
        complete: inventory.complete,
        nextCursor:
          cohort.length > options.limit ? (sources.at(-1)?.id ?? null) : null,
        shadowRecords: records.filter(
          (record) => record.enrollmentState === "SHADOW",
        ).length,
        clean:
          inventory.complete &&
          records.every((record) => record.issues.length === 0),
        deploymentReady: false,
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 },
  );
}

async function inventorySource(
  tx: Prisma.TransactionClient,
  source: Source,
  inventory: Inventory,
) {
  const issues: string[] = [];
  const enrollment = await tx.contentEditorialState.findUnique({
    where: { pageId: source.id },
    select: { enrollmentState: true },
  });

  if (enrollment && enrollment.enrollmentState !== "SHADOW") {
    issues.push("EDITORIAL:NON_SHADOW_ENROLLMENT");
  }

  try {
    captureWorkingAggregate(source);
  } catch {
    issues.push("UNSUPPORTED_WORKING_AGGREGATE");
  }

  issues.push(...(await legacyIssues(tx, source, inventory)));

  const history = await privateHistory(tx, source, inventory);

  issues.push(...history.issues);

  if (source.status === "PUBLISHED" && source.publishedAt === null) {
    issues.push("PUBLIC:LEGACY_UNDATED_ELIGIBILITY_DIVERGENCE");
  }

  return {
    id: source.id,
    kind: source.type,
    ownerId: source.authorId,
    enrollmentState: enrollment?.enrollmentState ?? "absent",
    privateVersions: history.count,
    issues: [...new Set(issues)].sort(),
  };
}

/** The private history is read in one bounded window; each retained version is checked against its own references and identity. */
async function privateHistory(
  tx: Prisma.TransactionClient,
  source: Source,
  inventory: Inventory,
) {
  const revisions = await tx.nPWorkingRevision.findMany({
    where: { pageId: source.id },
    orderBy: { version: "asc" },
    take: historyWindow + 1,
    select: {
      id: true,
      version: true,
      aggregate: true,
      media: { select: { targetId: true } },
      taxonomies: { select: { targetId: true } },
      pages: { select: { targetId: true } },
    },
  });
  const issues: string[] = [];

  if (revisions.length > historyWindow) {
    inventory.complete = false;
    issues.push("PRIVATE:HISTORY_LIMIT_EXCEEDED");
  }

  revisions.slice(0, historyWindow).forEach((revision, index) => {
    issues.push(
      ...privateRevisionIssues(
        source,
        revision,
        index,
        revision === revisions.at(-1),
      ),
    );
  });

  return { count: revisions.length, issues };
}

/** Legacy comparison is skipped, and the inventory marked incomplete, when a bounded read is over budget. */
async function legacyIssues(
  tx: Prisma.TransactionClient,
  source: Source,
  inventory: Inventory,
) {
  try {
    const [historyBudget] = await tx.$queryRaw<{ exceeded: boolean }[]>`
      SELECT EXISTS(SELECT 1 FROM "PageRevision" WHERE "pageId" = ${source.id} OFFSET 100 LIMIT 1)
        OR EXISTS(SELECT 1 FROM "ContentRevision" WHERE "pageId" = ${source.id} OFFSET 100 LIMIT 1) AS exceeded`;

    if (inventory.targetBudgetExceeded || historyBudget?.exceeded) {
      inventory.complete = false;

      return ["LEGACY:INVENTORY_LIMIT_EXCEEDED"];
    }

    const inspected = await inspectLegacyPage(tx, source.id);

    return inspected.populated
      ? inspected.issues.map((issue) => `SHADOW:${issue}`)
      : inspected.plan.issues.map((issue) => `LEGACY:${issue}`);
  } catch (error) {
    if (!(error instanceof BackfillConflictError)) {
      throw error;
    }

    return [`LEGACY:${error.code}`];
  }
}

type RetainedRevision = {
  id: string;
  version: number;
  aggregate: unknown;
  media: { targetId: string }[];
  taxonomies: { targetId: string }[];
  pages: { targetId: string }[];
};

function privateRevisionIssues(
  source: Source,
  revision: RetainedRevision,
  index: number,
  isLatest: boolean,
) {
  const issues: string[] = [];

  if (revision.version !== index + 1) {
    issues.push(`PRIVATE:${revision.version}:HISTORY_GAP`);
  }

  const parsed = WorkingAggregateSchema.safeParse(revision.aggregate);

  if (!parsed.success) {
    issues.push(`PRIVATE:${revision.version}:INVALID_AGGREGATE`);

    return issues;
  }

  if (
    parsed.data.pageId !== source.id ||
    parsed.data.kind !== source.type ||
    parsed.data.ownerId !== source.authorId
  ) {
    issues.push(`PRIVATE:${revision.version}:IDENTITY_DRIFT`);
  }

  if (referenceIndexDrifts(revision, parsed.data.snapshot)) {
    issues.push(`PRIVATE:${revision.version}:REFERENCE_INDEX_MISMATCH`);
  }

  if (isLatest) {
    try {
      assertWorkingAggregateBase(parsed.data, source);
    } catch {
      issues.push("PRIVATE:SOURCE_DRIFT");
    }
  }

  return issues;
}

/** The stored reference index must list exactly the references the aggregate snapshot implies. */
function referenceIndexDrifts(
  revision: RetainedRevision,
  snapshot: Parameters<typeof mapEditorialReferenceEdges>[1],
) {
  const { edges } = mapEditorialReferenceEdges(revision.id, snapshot);
  const referenceSets = [
    {
      expected: edges.media.map((edge) => edge.mediaId),
      retained: revision.media,
    },
    {
      expected: edges.taxonomies.map((edge) => edge.taxonomyId),
      retained: revision.taxonomies,
    },
    {
      expected: edges.pages.map((edge) => edge.targetPageId),
      retained: revision.pages,
    },
  ];

  return referenceSets.some(({ expected, retained }) => {
    const ids = new Set(expected);

    return (
      ids.size !== retained.length ||
      retained.some((edge) => !ids.has(edge.targetId))
    );
  });
}
