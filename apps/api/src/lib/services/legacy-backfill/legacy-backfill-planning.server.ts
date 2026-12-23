import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  canonicalEditorialJson,
  EditorialSnapshotSchema,
} from "@nextpress/shared/editorial-contracts";

import {
  ADAPTER_VERSION,
  BackfillConflictError,
  digestLegacySource,
  mapLegacyRevisionHistory,
} from "./legacy-backfill-mapping.server";
import {
  legacyPageMapping,
  mapEditorialReferenceEdges,
} from "../editorial-mapping";

import type {
  Prisma,
  PrismaClient,
} from "@nextpress/db/generated/prisma/client";

export { BackfillConflictError, mapLegacyRevisionHistory };

type BackfillClient = PrismaClient | Prisma.TransactionClient;
type IncludedPage = Prisma.PageGetPayload<{ include: typeof include }>;
type CurrentMapping = ReturnType<typeof legacyPageMapping>;

function isPrismaClient(db: BackfillClient): db is PrismaClient {
  return "$transaction" in db;
}

const include = {
  taxonomies: { include: { taxonomy: true } },
  gallery: true,
} as const;

export async function dryRunLegacyBackfill(db: PrismaClient = prisma) {
  const report = await reconcileLegacyContent(db);

  return {
    ...report,
    required: report.records.filter((row) => row.state === "required").length,
    enrolled: report.reconciled,
    conflicts: report.records.filter((row) => row.state === "conflict").length,
    unsupported: report.records.filter((row) => row.state === "held").length,
  };
}

/** Read-only expected records shared by reconciliation and the isolated persistence test driver. */
export async function planLegacyPage(db: BackfillClient, pageId: string) {
  const page = await db.page.findUniqueOrThrow({
    where: { id: pageId },
    include,
  });

  const sources = await readPlanningSources(db, pageId);

  const history = mapLegacyRevisionHistory(
    pageId,
    sources.records,
    sources.targets,
    sources.imports,
  );
  const issues = history.flatMap((item) => item.issues);
  const mapped = mapCurrentSnapshot(page);

  if (page.status === "PUBLISHED" && !page.publishedAt) {
    issues.push("MISSING_PUBLICATION_TIMESTAMP");
  }

  if (page.authorId && !sources.targets.userIds.has(page.authorId)) {
    issues.push("MISSING_AUTHOR");
  }

  const baselineId = `legacy-baseline-${digestLegacySource(pageId).slice(0, 48)}`;
  const references = mapEditorialReferenceEdges(
    baselineId,
    mapped.snapshot,
    sources.targets,
  );
  issues.push(...references.issues);
  const number = history.length + 1;

  return {
    issues: [...new Set(issues)].sort(),
    ...relationshipRecords(
      history,
      references,
      baselineRevisionRecord(page, baselineId, number, mapped),
    ),
    state: stateRecord(page, baselineId, number, mapped),
    draft: draftRecord(page, baselineId),
    publications: mapped.published ? [publicationRecord(page, baselineId)] : [],
    slugs: mapped.published
      ? [{ normalizedSlug: page.slug, pageId, releaseGeneration: 1 }]
      : [],
    checkpoint: checkpointRecord(page, mapped, history, baselineId),
  };
}

/** Revision, import and relationship rows: history first, then the baseline and current references. */
function relationshipRecords(
  history: ReturnType<typeof mapLegacyRevisionHistory>,
  references: ReturnType<typeof mapEditorialReferenceEdges>,
  baseline: ReturnType<typeof baselineRevisionRecord>,
) {
  return {
    revisions: [
      ...history.map((item) => ({
        ...item.revision,
        aggregate: null,
        sourceRevisionId: null,
        baseRevisionId: null,
        provenance: null,
      })),
      baseline,
    ],
    imports: history.map((item) => item.importRecord),
    media: [
      ...history.flatMap((item) => item.edges.media),
      ...references.edges.media,
    ],
    taxonomies: [
      ...history.flatMap((item) => item.edges.taxonomies),
      ...references.edges.taxonomies,
    ],
    pages: [
      ...history.flatMap((item) => item.edges.pages),
      ...references.edges.pages,
    ],
  };
}

function mapCurrentSnapshot(page: IncludedPage): CurrentMapping {
  try {
    const mapped = legacyPageMapping(page);
    EditorialSnapshotSchema.parse(mapped.snapshot);

    return mapped;
  } catch {
    throw new BackfillConflictError("UNSUPPORTED_CURRENT_SNAPSHOT");
  }
}

/** The page's history, target identities and import records, read in one place for planning. */
async function readPlanningSources(db: BackfillClient, pageId: string) {
  const reads = [
    () => db.media.findMany({ select: { id: true } }),
    () => db.taxonomy.findMany({ select: { id: true } }),
    () => db.page.findMany({ select: { id: true } }),
    () => db.user.findMany({ select: { id: true } }),
    () => db.pageRevision.findMany({ where: { pageId } }),
    () => db.contentLegacyRevisionImport.findMany({ where: { pageId } }),
  ] as const;
  const [media, taxonomies, pages, users, records, imports] = isPrismaClient(db)
    ? await Promise.all([
        reads[0](),
        reads[1](),
        reads[2](),
        reads[3](),
        reads[4](),
        reads[5](),
      ])
    : [
        await reads[0](),
        await reads[1](),
        await reads[2](),
        await reads[3](),
        await reads[4](),
        await reads[5](),
      ];

  return {
    targets: {
      mediaIds: new Set(media.map((item) => item.id)),
      taxonomyIds: new Set(taxonomies.map((item) => item.id)),
      pageIds: new Set(pages.map((item) => item.id)),
      userIds: new Set(users.map((item) => item.id)),
    },
    records,
    imports,
  };
}

function baselineRevisionRecord(
  page: IncludedPage,
  baselineId: string,
  number: number,
  mapped: CurrentMapping,
) {
  return {
    id: baselineId,
    pageId: page.id,
    number,
    schemaVersion: 1,
    aggregate: mapped.snapshot,
    rawSource: null,
    coverage: { kind: "complete", schemaVersion: 1 },
    aggregateHash: mapped.hash,
    actorId: page.authorId,
    createdAt: page.updatedAt,
    reason: "LEGACY_IMPORT",
    sourceRevisionId: null,
    baseRevisionId: null,
    provenance: null,
  };
}

function publicationRecord(page: IncludedPage, baselineId: string) {
  const operationHash = digestLegacySource(`publication:${page.id}`);

  return {
    id: `legacy-publication-${digestLegacySource(page.id).slice(0, 44)}`,
    pageId: page.id,
    revisionId: baselineId,
    generation: 1,
    action: "PUBLISH",
    actorId: page.authorId,
    committedAt: page.updatedAt,
    effectiveAt: page.publishedAt,
    displayedPublishedAt: page.publishedAt,
    operationId: `${operationHash.slice(0, 8)}-${operationHash.slice(8, 12)}-4${operationHash.slice(13, 16)}-a${operationHash.slice(17, 20)}-${operationHash.slice(20, 32)}`,
    enrollmentEpoch: 0,
  };
}

function stateRecord(
  page: IncludedPage,
  baselineId: string,
  number: number,
  mapped: CurrentMapping,
) {
  return {
    pageId: page.id,
    contentVersion: 0,
    nextRevisionNumber: number + 1,
    visibility: mapped.published ? "PUBLIC" : "PRIVATE",
    liveRevisionId: mapped.published ? baselineId : null,
    initialRevisionId: baselineId,
    lastPublishedAt: mapped.published ? page.publishedAt : null,
    enrollmentState: "SHADOW",
    enrollmentEpoch: 0,
    enrolledAt: null,
    updatedAt: page.updatedAt,
  };
}

function draftRecord(page: IncludedPage, baselineId: string) {
  return {
    pageId: page.id,
    draftVersion: 0,
    baseContentVersion: 0,
    revisionId: baselineId,
    updatedById: page.authorId,
    updatedAt: page.updatedAt,
  };
}

function checkpointRecord(
  page: IncludedPage,
  mapped: CurrentMapping,
  history: ReturnType<typeof mapLegacyRevisionHistory>,
  baselineId: string,
) {
  return {
    pageId: page.id,
    adapterVersion: ADAPTER_VERSION,
    sourceFingerprint: digestLegacySource(
      canonicalEditorialJson(
        JSON.parse(
          JSON.stringify({
            page: {
              ...page,
              taxonomies: [...page.taxonomies].sort((a, b) =>
                a.taxonomyId < b.taxonomyId
                  ? -1
                  : a.taxonomyId > b.taxonomyId
                    ? 1
                    : 0,
              ),
              gallery: mapped.snapshot.relationships.gallery,
            },
            sources: history.map((item) => item.revision.aggregateHash),
          }),
        ),
      ),
    ),
    projectionHash: mapped.hash,
    baselineRevisionId: baselineId,
    status: "VERIFIED",
    capturedWorkingVersion: page.workingVersion,
    failureCode: null,
  };
}

// Compare all semantic columns, including nullable provenance. Operational import/check times are excluded.
function comparableRows(rows: readonly object[], keys?: readonly string[]) {
  return rows
    .map((row) => {
      const columns = Object.fromEntries(
        Object.entries(row).filter(([key]) => !keys || keys.includes(key)),
      );

      return canonicalEditorialJson(JSON.parse(JSON.stringify(columns)));
    })
    .sort();
}

export async function inspectLegacyPage(db: BackfillClient, pageId: string) {
  const plan = await planLegacyPage(db, pageId);
  const actual = await readActualRows(db, pageId);
  const expected = {
    ...plan,
    state: [plan.state],
    draft: [plan.draft],
    checkpoint: [plan.checkpoint],
  };
  const issues = [...plan.issues];
  let populated = false;

  for (const key of Object.keys(actual) as (keyof typeof actual)[]) {
    const rows = actual[key];
    populated ||= rows.length > 0;
    const wanted = expected[key];
    const columns = wanted[0] ? Object.keys(wanted[0]) : undefined;

    if (
      canonicalEditorialJson(comparableRows(rows, columns)) !==
      canonicalEditorialJson(comparableRows(wanted))
    ) {
      issues.push(`MISMATCH_${key.toUpperCase()}`);
    }
  }

  if (await hasEditorialActivity(db, pageId)) {
    populated = true;
    issues.push("EXISTING_EDITORIAL_ACTIVITY");
  }

  if (await hasSlugConflict(db, pageId, plan)) {
    issues.push("SLUG_CONFLICT");
  }

  return { plan, populated, issues: [...new Set(issues)].sort() };
}

async function readActualRows(db: BackfillClient, pageId: string) {
  const where = { pageId };
  const revisionWhere = { revision: { pageId } };

  return {
    revisions: await db.contentRevision.findMany({ where }),
    imports: await db.contentLegacyRevisionImport.findMany({ where }),
    media: await db.contentRevisionMedia.findMany({ where: revisionWhere }),
    taxonomies: await db.contentRevisionTaxonomy.findMany({
      where: revisionWhere,
    }),
    pages: await db.contentRevisionPageReference.findMany({
      where: revisionWhere,
    }),
    state: await db.contentEditorialState.findMany({ where }),
    draft: await db.contentDraft.findMany({ where }),
    publications: await db.contentPublication.findMany({ where }),
    slugs: await db.contentSlugReservation.findMany({ where }),
    checkpoint: await db.contentMigrationCheckpoint.findMany({ where }),
  };
}

/** Schedules, leases and operations mean the page already has editorial activity. */
async function hasEditorialActivity(db: BackfillClient, pageId: string) {
  const where = { pageId };
  const countReads = [
    () => db.contentScheduledRelease.count({ where }),
    () => db.contentEditLease.count({ where }),
    () => db.contentEditLeaseEvent.count({ where }),
    () => db.editorialOperation.count({ where }),
  ];
  const extras = isPrismaClient(db)
    ? await Promise.all([
        countReads[0](),
        countReads[1](),
        countReads[2](),
        countReads[3](),
      ])
    : [
        await countReads[0](),
        await countReads[1](),
        await countReads[2](),
        await countReads[3](),
      ];

  return extras.some(Boolean);
}

async function hasSlugConflict(
  db: BackfillClient,
  pageId: string,
  plan: Awaited<ReturnType<typeof planLegacyPage>>,
) {
  const slugOwner = await db.contentSlugReservation.findUnique({
    where: { normalizedSlug: plan.slugs[0]?.normalizedSlug ?? "" },
  });

  return Boolean(plan.slugs.length && slugOwner && slugOwner.pageId !== pageId);
}

export async function reconcileLegacyContent(db: PrismaClient = prisma) {
  return db.$transaction(reconcileLegacySnapshot, {
    isolationLevel: "RepeatableRead",
    timeout: 30000,
  });
}

async function reconcileLegacySnapshot(db: Prisma.TransactionClient) {
  const pages = await db.page.findMany({
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const records = [];

  for (const page of pages) {
    try {
      const result = await inspectLegacyPage(db, page.id);
      let state = "enrolled";

      if (result.issues.length) {
        state = result.populated ? "conflict" : "required";
      }

      if (result.plan.issues.length && !result.populated) {
        state = "held";
      }

      records.push({
        id: page.id,
        state,
        issues: result.issues,
      });
    } catch (error) {
      if (!(error instanceof BackfillConflictError)) {
        throw error;
      }

      records.push({ id: page.id, state: "held", issues: [error.code] });
    }
  }

  return {
    records,
    reconciled: records.filter((row) => row.state === "enrolled").length,
    clean: records.every((row) => row.state === "enrolled"),
  };
}
