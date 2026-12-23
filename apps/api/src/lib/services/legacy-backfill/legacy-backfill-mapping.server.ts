import "server-only";

import {
  canonicalEditorialJson,
  RevisionCoverageSchema,
  type EditorialSnapshot,
} from "@nextpress/shared/editorial-contracts";
import { readPageDocument } from "@nextpress/shared/page-document";
import { createHash } from "node:crypto";

import {
  mapEditorialReferenceEdges,
  type ReferenceTargets,
} from "../editorial-mapping";

import type {
  ContentLegacyRevisionImport,
  PageRevision,
  Prisma,
} from "@nextpress/db/generated/prisma/client";

export const ADAPTER_VERSION = 1;

export class BackfillConflictError extends Error {
  constructor(readonly code: string) {
    super("Legacy content backfill conflict");
  }
}

export function digestLegacySource(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Partial history retains source bytes and metadata; current Page relationships are never inherited. */
export function mapLegacyRevisionHistory(
  pageId: string,
  revisions: readonly PageRevision[],
  targets: ReferenceTargets,
  existing: readonly ContentLegacyRevisionImport[] = [],
) {
  const ordered = [...revisions].sort(
    (a, b) =>
      a.workingVersion - b.workingVersion ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const seen = new Set<string>();

  return ordered.map((source, index) => {
    assertHistoryIdentity(source, pageId, seen);

    return mapHistoryEntry({
      source,
      index,
      pageId,
      targets,
      existing,
    });
  });
}

function assertHistoryIdentity(
  source: PageRevision,
  pageId: string,
  seen: Set<string>,
) {
  if (source.pageId !== pageId || seen.has(source.id)) {
    throw new BackfillConflictError("INVALID_HISTORY_IDENTITY");
  }

  seen.add(source.id);
}

function mapHistoryEntry(input: {
  source: PageRevision;
  index: number;
  pageId: string;
  targets: ReferenceTargets;
  existing: readonly ContentLegacyRevisionImport[];
}) {
  const { source, index, pageId, targets, existing } = input;
  const { rawSource, sourceHash, revisionId } = historyIdentity(pageId, source);
  const { document, issues } = readHistoryDocument(source);
  const coverage = historyCoverage(source.id, issues);
  const references = historyReferences(revisionId, source, document, targets);
  issues.push(...references.issues);

  if (source.authorId && !targets.userIds.has(source.authorId)) {
    issues.push("MISSING_AUTHOR");
  }

  const imported = existing.find((item) => item.legacyRevisionId === source.id);

  if (
    imported &&
    importConflicts(imported, { pageId, sourceHash, revisionId })
  ) {
    issues.push("HISTORY_IMPORT_CONFLICT");
  }

  const revision = historyRevisionRecord({
    source,
    index,
    pageId,
    revisionId,
    rawSource,
    sourceHash,
    coverage,
    targets,
  });

  return {
    revision,
    importRecord: {
      legacyRevisionId: source.id,
      pageId,
      revisionId,
      sourceHash,
      adapterVersion: ADAPTER_VERSION,
    },
    edges: references.edges,
    issues,
    state: historyState(issues, imported),
  };
}

/** A stored document that cannot be read is kept as an issue, not silently dropped. */
function readHistoryDocument(source: PageRevision) {
  const issues: string[] = [];
  let document: EditorialSnapshot["fields"]["pageDocument"] = null;

  if (source.pageDocument !== null) {
    try {
      const parsed = readPageDocument(source.pageDocument);

      if (parsed.supported) {
        document = parsed.document;
      } else {
        issues.push("UNSUPPORTED_PAGE_DOCUMENT");
      }
    } catch {
      issues.push("UNSUPPORTED_PAGE_DOCUMENT");
    }
  }

  return { document, issues };
}

/** Coverage records what the legacy revision preserves; an unreadable document is listed as unsupported. */
function historyCoverage(legacyRevisionId: string, issues: string[]) {
  return RevisionCoverageSchema.parse({
    kind: "legacy-partial",
    legacyRevisionId,
    covered: [
      "title",
      "slug",
      "excerpt",
      "content",
      "layout",
      ...(issues.length ? [] : ["pageDocument"]),
    ],
    unsupported: issues,
  });
}

/** Source bytes and the revision identity derived from them; identical bytes always map to the same identity. */
function historyIdentity(pageId: string, source: PageRevision) {
  const rawSource = canonicalEditorialJson({
    ...source,
    createdAt: source.createdAt.toISOString(),
    publishedAt: source.publishedAt?.toISOString() ?? null,
  });

  return {
    rawSource,
    sourceHash: digestLegacySource(rawSource),
    revisionId: `legacy-history-${digestLegacySource(`${pageId}:${source.id}`).slice(0, 48)}`,
  };
}

function historyState(
  issues: readonly string[],
  imported: ContentLegacyRevisionImport | undefined,
) {
  if (issues.length) {
    return "held" as const;
  }

  return imported ? ("existing" as const) : ("pending" as const);
}

/** A previous import is trusted only if it still names this page, source bytes, revision and adapter. */
function importConflicts(
  imported: ContentLegacyRevisionImport,
  expected: { pageId: string; sourceHash: string; revisionId: string },
) {
  return (
    imported.pageId !== expected.pageId ||
    imported.sourceHash !== expected.sourceHash ||
    imported.revisionId !== expected.revisionId ||
    imported.adapterVersion !== ADAPTER_VERSION
  );
}

function historyRevisionRecord(input: {
  source: PageRevision;
  index: number;
  pageId: string;
  revisionId: string;
  rawSource: string;
  sourceHash: string;
  coverage: ReturnType<typeof historyCoverage>;
  targets: ReferenceTargets;
}) {
  const { source, targets } = input;

  return {
    id: input.revisionId,
    pageId: input.pageId,
    number: input.index + 1,
    schemaVersion: 1,
    rawSource: input.rawSource,
    coverage: input.coverage,
    aggregateHash: input.sourceHash,
    actorId:
      source.authorId && targets.userIds.has(source.authorId)
        ? source.authorId
        : null,
    createdAt: source.createdAt,
    reason: "LEGACY_IMPORT",
  } satisfies Prisma.ContentRevisionCreateManyInput;
}

/** Only the stored document has historical references. Absent historical fields stay absent in rawSource. */
function historyReferences(
  revisionId: string,
  source: PageRevision,
  document: EditorialSnapshot["fields"]["pageDocument"],
  targets: ReferenceTargets,
) {
  return mapEditorialReferenceEdges(
    revisionId,
    {
      fields: {
        pageDocument: document,
        parentId: null,
        listingTaxonomyId: null,
        content: source.content,
        excerpt: source.excerpt,
      },
      relationships: {
        coverId: null,
        gallery: [],
        tagIds: [],
        categoryIds: [],
      },
    },
    targets,
  );
}
