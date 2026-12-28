import "server-only";

import { pageLayouts } from "@nextpress/shared/content";
import { canonicalEditorialJson } from "@nextpress/shared/editorial-contracts";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  contentWriteWhere,
  type ContentActor,
} from "@/lib/auth/content-access";
import { editorImageSelect } from "@/lib/repos/page-queries";
import {
  WorkingAggregateSaveSchema,
  type WorkingAggregate,
} from "@/lib/validation/working-aggregate";

import { mapEditorialReferenceEdges } from "./editorial-mapping";
import { recordedTaxonomies } from "./page-revisions.server";
import {
  assertWorkingAggregateBase,
  captureWorkingAggregate,
  restoreLegacyWorkingAggregate,
  WorkingAggregateConflictError,
} from "./working-aggregate";
import {
  assertCommandShape,
  assertExpectedVersions,
  commandRequestHash,
  editDraft,
  insertWorkingRevision,
  latestDraft,
  recordDraftRevision,
  replayedCommit,
  withCommandReceipt,
  type DraftState,
} from "./working-aggregate-draft.server";
import { applyCommandOperation } from "./working-aggregate-lifecycle.server";
import {
  lockPublicationActor,
  lockSource,
  type LockedSource,
} from "./working-aggregate-locks.server";
import { publishSourceAggregate } from "./working-aggregate-publication.server";
import { assertEditorialReferences } from "./working-aggregate-references.server";
import { workingPersistenceFailure } from "./working-persistence-errors";

import type {
  PageRevision,
  Prisma,
  PrismaClient,
} from "@nextpress/db/generated/prisma/client";
import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";

import type { WorkingAggregateSaveCommand } from "./working-aggregate-lifecycle.server";

function persistenceFailure(error: unknown): never {
  const failure = workingPersistenceFailure(error);

  if (failure) {
    throw new WorkingAggregateConflictError(failure);
  }

  throw error;
}

export async function loadWorkingAggregate(
  db: PrismaClient,
  pageId: string,
  actor: ContentActor,
  options: { includeSourceMetadata?: boolean } = {},
) {
  return db
    .$transaction(
      async (tx) => {
        const { source, sourceVersion } = await lockSource(tx, pageId, actor);
        const draft = await latestDraft(tx, pageId, source, sourceVersion);

        if (
          draft.aggregate.ownerId !== source.authorId ||
          draft.aggregate.kind !== source.type
        ) {
          throw new WorkingAggregateConflictError("IDENTITY_CONFLICT");
        }

        return {
          ...draft,
          ...(options.includeSourceMetadata
            ? await loadSourceMetadata(tx, {
                pageId,
                source,
                sourceVersion,
                draft,
              })
            : {}),
        };
      },
      { isolationLevel: "ReadCommitted", timeout: 5000 },
    )
    .catch(persistenceFailure);
}

/** Source-side context for the editor: labels, history and private changes not yet saved. */
async function loadSourceMetadata(
  tx: Prisma.TransactionClient,
  input: {
    pageId: string;
    source: LockedSource;
    sourceVersion: number;
    draft: DraftState;
  },
) {
  const { source, draft } = input;
  const { fields, relationships } = draft.aggregate.snapshot;
  const taxonomyIds = [
    ...relationships.tagIds,
    ...relationships.categoryIds,
    ...(fields.layout === pageLayouts.posts && fields.listingTaxonomyId
      ? [fields.listingTaxonomyId]
      : []),
  ];
  const taxonomyLabels = await tx.taxonomy.findMany({
    where: { id: { in: taxonomyIds }, type: { in: ["TAG", "CATEGORY"] } },
    select: { id: true, name: true, slug: true },
    orderBy: { id: "asc" },
  });

  const mediaLabels = await tx.media.findMany({
    where: {
      id: {
        in: [
          ...(relationships.coverId ? [relationships.coverId] : []),
          ...relationships.gallery.map(({ mediaId }) => mediaId),
        ],
      },
    },
    select: editorImageSelect,
  });

  const history = await tx.$queryRaw<{ version: number; title: string }[]>`
      SELECT version, aggregate #>> '{snapshot,fields,title}' AS title
      FROM "NPWorkingRevision" WHERE "pageId" = ${input.pageId}
      ORDER BY version DESC LIMIT 100`;

  const author = source.authorId
    ? await tx.user.findUnique({
        where: { id: source.authorId },
        select: { name: true },
      })
    : null;

  const legacyHistory = await tx.pageRevision.findMany({
    where: { pageId: input.pageId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
  });

  return {
    currentSourceVersion: input.sourceVersion,
    pendingPrivateChanges: hasPendingPrivateChanges(draft.aggregate, source),
    taxonomyLabels,
    mediaLabels,
    authorName: author?.name ?? null,
    history: history.map((revision) => ({
      version: revision.version,
      title: revision.title,
    })),
    legacyHistory: restorableLegacyRevisions(draft.aggregate, legacyHistory),
  };
}

function hasPendingPrivateChanges(
  aggregate: WorkingAggregate,
  source: LockedSource,
): boolean {
  return (
    canonicalEditorialJson({
      snapshot: aggregate.snapshot,
      raw: aggregate.rawPageDocument,
    }) !==
    canonicalEditorialJson({
      snapshot: captureWorkingAggregate(source).snapshot,
      raw: source.pageDocument,
    })
  );
}

function restorableLegacyRevisions(
  aggregate: WorkingAggregate,
  revisions: PageRevision[],
) {
  return revisions
    .filter((revision) => isRestorableLegacyRevision(aggregate, revision))
    .map((revision) => ({
      id: revision.id,
      title: revision.title,
      createdAt: revision.createdAt.toISOString(),
    }));
}

function isRestorableLegacyRevision(
  aggregate: WorkingAggregate,
  revision: PageRevision,
): boolean {
  try {
    restoreLegacyWorkingAggregate(
      aggregate,
      revision,
      recordedTaxonomies(revision.taxonomies),
    );

    return true;
  } catch (error) {
    if (
      error instanceof WorkingAggregateConflictError ||
      error instanceof z.ZodError
    ) {
      return false;
    }

    throw error;
  }
}

export async function saveWorkingAggregate(
  db: PrismaClient,
  input: unknown,
  actor: ContentActor,
  options: { scheduledExecution?: boolean } = {},
) {
  const command = WorkingAggregateSaveSchema.parse(input);
  contentWriteWhere(actor);
  const lifecycle =
    command.operation !== undefined &&
    ["PUBLISH", "UNPUBLISH", "SCHEDULE", "CANCEL_SCHEDULE", "EXECUTE"].includes(
      command.operation,
    );

  const hasDraftEdit =
    Object.keys(command.edit.patch).length > 0 ||
    command.edit.publicationIntent !== undefined;

  assertCommandShape(command, {
    lifecycle,
    hasDraftEdit,
    scheduledExecution: options.scheduledExecution,
  });

  const requestHash = commandRequestHash(command, actor);

  return db
    .$transaction(
      (tx) => commitCommand(tx, { command, actor, lifecycle, requestHash }),
      { isolationLevel: "ReadCommitted", timeout: 15000 },
    )
    .catch(persistenceFailure);
}

/** Lock, replay or validate the command against the stored draft, then apply it and persist the result. */
async function commitCommand(
  tx: Prisma.TransactionClient,
  input: {
    command: WorkingAggregateSaveCommand;
    actor: ContentActor;
    lifecycle: boolean;
    requestHash: string;
  },
) {
  const { command, actor, lifecycle, requestHash } = input;

  if (lifecycle) {
    await lockPublicationActor(tx, actor);
  }

  const { source, sourceVersion } = await lockSource(tx, command.pageId, actor);
  const replayed = await replayedCommit(tx, command, source, requestHash);

  if (replayed) {
    return replayed;
  }

  const current = await latestDraft(tx, command.pageId, source, sourceVersion);
  assertExpectedVersions(command, current, sourceVersion);

  if (command.operation !== "RESET") {
    assertWorkingAggregateBase(current.aggregate, source);
  }

  let aggregate = await editDraft(tx, { command, current, actor, source });

  if (lifecycle && current.version === 0) {
    throw new WorkingAggregateConflictError("PUBLICATION_COMMAND_CONFLICT");
  }

  aggregate = await applyCommandOperation(tx, {
    command,
    actor,
    source,
    currentVersion: current.version,
    aggregate,
  });

  return persistCommit(tx, {
    command,
    actor,
    lifecycle,
    requestHash,
    source,
    sourceVersion,
    current,
    aggregate,
  });
}

async function persistCommit(
  tx: Prisma.TransactionClient,
  input: {
    command: WorkingAggregateSaveCommand;
    actor: ContentActor;
    lifecycle: boolean;
    requestHash: string;
    source: LockedSource;
    sourceVersion: number;
    current: DraftState;
    aggregate: WorkingAggregate;
  },
) {
  const { command, current } = input;
  const revisionId = randomUUID();

  await assertCommitReferences(tx, {
    command,
    actor: input.actor,
    current,
    aggregate: input.aggregate,
    revisionId,
  });

  const settled = await settleCommit(tx, input);

  // Execution may retain a newer private snapshot while publishing its pin.
  // Its existing immutable references remain retained; index the final snapshot.
  const { edges } = mapEditorialReferenceEdges(
    revisionId,
    settled.aggregate.snapshot,
  );
  const version = current.version + 1;
  const saved = { ...settled.aggregate, savedAt: new Date().toISOString() };

  await insertWorkingRevision(tx, {
    revisionId,
    pageId: command.pageId,
    version,
    sourceVersion: settled.acceptedSourceVersion,
    requestId: command.requestId,
    requestHash: input.requestHash,
    aggregate: saved,
    edges,
  });

  return {
    version,
    sourceVersion: settled.acceptedSourceVersion,
    aggregate: saved,
    // Only a Homepage publish that removed references reports a notice; replays omit it too.
    ...(settled.homepagePublication
      ? { homepagePublication: settled.homepagePublication }
      : {}),
  };
}

/** Authors may attach only their own uploads; media already held by the stored draft stays valid. */
async function assertCommitReferences(
  tx: Prisma.TransactionClient,
  input: {
    command: WorkingAggregateSaveCommand;
    actor: ContentActor;
    current: DraftState;
    aggregate: WorkingAggregate;
    revisionId: string;
  },
) {
  const { command, actor, current, aggregate, revisionId } = input;
  const { edges } = mapEditorialReferenceEdges(revisionId, aggregate.snapshot);
  const restrictNewMedia =
    actor.role === "AUTHOR" && command.operation === undefined;
  const retainedMedia = new Set(
    restrictNewMedia
      ? mapEditorialReferenceEdges(
          revisionId,
          current.aggregate.snapshot,
        ).edges.media.map(({ mediaId }) => mediaId)
      : [],
  );

  await assertEditorialReferences(tx, edges, {
    actorId: actor.id,
    layout: aggregate.snapshot.fields.layout,
    restrictNewMedia,
    retainedMedia,
  });
}

/**
 * Publish or record the accepted change. Publication binds the draft to the
 * fence version the page now carries; a plain draft save binds to its own
 * history record, and a lifecycle command without a page write keeps the
 * source version it locked.
 */
async function settleCommit(
  tx: Prisma.TransactionClient,
  input: {
    command: WorkingAggregateSaveCommand;
    actor: ContentActor;
    lifecycle: boolean;
    source: LockedSource;
    sourceVersion: number;
    current: DraftState;
    aggregate: WorkingAggregate;
  },
): Promise<{
  acceptedSourceVersion: number;
  aggregate: WorkingAggregate;
  homepagePublication: HomepagePublicationNotice | null;
}> {
  const { command, actor, source, current } = input;
  let acceptedSourceVersion = input.sourceVersion;
  let aggregate = input.aggregate;
  let homepagePublication: HomepagePublicationNotice | null = null;

  if (
    command.operation === "PUBLISH" ||
    command.operation === "UNPUBLISH" ||
    command.operation === "EXECUTE"
  ) {
    ({ acceptedSourceVersion, aggregate, homepagePublication } =
      await publishSourceAggregate(tx, {
        operation: command.operation,
        actorId: actor.id,
        source,
        currentAggregate: current.aggregate,
        aggregate,
      }));
  }

  if (input.lifecycle) {
    return {
      acceptedSourceVersion,
      aggregate: withCommandReceipt(aggregate, command, actor, current),
      homepagePublication,
    };
  }

  return {
    acceptedSourceVersion: await recordDraftRevision(tx, {
      operation: command.operation,
      actorId: actor.id,
      source,
      aggregate,
    }),
    aggregate,
    homepagePublication,
  };
}
