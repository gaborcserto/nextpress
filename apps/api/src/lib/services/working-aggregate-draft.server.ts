import "server-only";

import { pageLayouts } from "@nextpress/shared/content";
import { canonicalEditorialJson } from "@nextpress/shared/editorial-contracts";
import { createHash } from "node:crypto";
import { z } from "zod";

import {
  WorkingAggregateSchema,
  type WorkingAggregate,
} from "@/lib/validation/working-aggregate";

import { homepageCompositionReferencesMissing } from "./homepage-composition.server";
import { recordPageRevision } from "./page-revisions.server";
import {
  captureWorkingAggregate,
  prepareWorkingAggregateEdit,
  WorkingAggregateConflictError,
} from "./working-aggregate";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

import type { ContentActor } from "@/lib/auth/content-access";

import type { mapEditorialReferenceEdges } from "./editorial-mapping";
import type { WorkingAggregateSaveCommand } from "./working-aggregate-lifecycle.server";
import type { LockedSource } from "./working-aggregate-locks.server";

const storedSchema = z.object({
  version: z.number().int().positive(),
  sourceVersion: z.number().int().nonnegative(),
  requestHash: z.string(),
  aggregate: WorkingAggregateSchema,
});

/** The newest committed draft, or the live page as version zero before any draft exists. */
export type DraftState = {
  version: number;
  sourceVersion: number;
  aggregate: WorkingAggregate;
};

export async function latestDraft(
  tx: Prisma.TransactionClient,
  pageId: string,
  source: LockedSource,
  sourceVersion: number,
): Promise<DraftState> {
  const rows = await tx.$queryRaw<unknown[]>`
      SELECT version, "sourceVersion", "requestHash", aggregate FROM "NPWorkingRevision"
      WHERE "pageId" = ${pageId} ORDER BY version DESC LIMIT 1`;

  if (!rows.length) {
    return {
      version: 0,
      sourceVersion,
      aggregate: captureWorkingAggregate(source),
    };
  }

  const stored = storedSchema.parse(rows[0]);

  return {
    version: stored.version,
    sourceVersion: stored.sourceVersion,
    aggregate: stored.aggregate,
  };
}

export function assertCommandShape(
  command: WorkingAggregateSaveCommand,
  options: {
    lifecycle: boolean;
    hasDraftEdit: boolean;
    scheduledExecution: boolean | undefined;
  },
) {
  if (
    (command.operation === "EXECUTE" && !options.scheduledExecution) ||
    (command.operation === "SCHEDULE") !==
      (command.scheduledFor !== undefined) ||
    (options.lifecycle && options.hasDraftEdit)
  ) {
    throw new WorkingAggregateConflictError("PUBLICATION_COMMAND_CONFLICT");
  }

  if (
    (command.operation === "RESTORE") !==
      (command.restoreVersion !== undefined) ||
    (command.operation === "RESTORE_LEGACY") !==
      (command.legacyRevisionId !== undefined) ||
    ((command.operation === "RESTORE" ||
      command.operation === "RESTORE_LEGACY") &&
      options.hasDraftEdit)
  ) {
    throw new WorkingAggregateConflictError("RESTORE_COMMAND_CONFLICT");
  }

  if (command.operation === "RESET" && options.hasDraftEdit) {
    throw new WorkingAggregateConflictError("RESET_COMMAND_CONFLICT");
  }
}

export function commandRequestHash(
  command: WorkingAggregateSaveCommand,
  actor: ContentActor,
) {
  return createHash("sha256")
    .update(
      canonicalEditorialJson({
        command,
        actor: { id: actor.id, role: actor.role },
      }),
    )
    .digest("hex");
}

/** A retried request returns the commit it already made; reusing its id for different content is a conflict. */
export async function replayedCommit(
  tx: Prisma.TransactionClient,
  command: WorkingAggregateSaveCommand,
  source: LockedSource,
  requestHash: string,
): Promise<DraftState | null> {
  const replay = await tx.$queryRaw<unknown[]>`
      SELECT version, "sourceVersion", "requestHash", aggregate FROM "NPWorkingRevision"
      WHERE "pageId" = ${command.pageId} AND "requestId" = ${command.requestId}::uuid`;

  if (!replay.length) {
    return null;
  }

  const stored = storedSchema.parse(replay[0]);

  if (
    stored.requestHash !== requestHash ||
    stored.aggregate.ownerId !== source.authorId ||
    stored.aggregate.kind !== source.type
  ) {
    throw new WorkingAggregateConflictError("REQUEST_REUSE_CONFLICT");
  }

  return {
    version: stored.version,
    sourceVersion: stored.sourceVersion,
    aggregate: stored.aggregate,
  };
}

export function assertExpectedVersions(
  command: WorkingAggregateSaveCommand,
  current: DraftState,
  sourceVersion: number,
) {
  if (current.version !== command.expectedDraftVersion) {
    throw new WorkingAggregateConflictError("DRAFT_VERSION_CONFLICT");
  }

  if (
    sourceVersion !== command.expectedSourceVersion ||
    (command.operation !== "RESET" && current.sourceVersion !== sourceVersion)
  ) {
    throw new WorkingAggregateConflictError("SOURCE_VERSION_CONFLICT");
  }
}

/** Apply the requested edit to the stored draft, or restart from the live page for a reset. */
export async function editDraft(
  tx: Prisma.TransactionClient,
  input: {
    command: WorkingAggregateSaveCommand;
    current: DraftState;
    actor: ContentActor;
    source: LockedSource;
  },
): Promise<WorkingAggregate> {
  const { command, current, actor, source } = input;
  const edited = prepareWorkingAggregateEdit(
    current.aggregate,
    command.edit,
    actor,
  );

  assertHomepageProtections(source, command, edited);

  if (command.edit.patch.homepageComposition) {
    // Composition is a property of the Home page only; references are checked on every draft save.
    if (edited.snapshot.fields.layout !== pageLayouts.home) {
      throw new WorkingAggregateConflictError("REFERENCE_CONFLICT");
    }

    if (
      await homepageCompositionReferencesMissing(
        tx,
        command.edit.patch.homepageComposition,
      )
    ) {
      throw new WorkingAggregateConflictError("REFERENCE_CONFLICT");
    }
  }

  let aggregate: WorkingAggregate =
    command.operation === "RESET" ? captureWorkingAggregate(source) : edited;

  if (command.operation === "RESET" && current.aggregate.release) {
    aggregate = { ...aggregate, release: current.aggregate.release };
  }

  return aggregate;
}

/**
 * The Homepage keeps its layout and stays published. Its draft can still be edited,
 * saved, previewed and restored, so only the identity and unpublish paths are refused.
 */
function assertHomepageProtections(
  source: LockedSource,
  command: WorkingAggregateSaveCommand,
  edited: WorkingAggregate,
) {
  if (source.layout !== pageLayouts.home) {
    // The Homepage is created during installation, so no ordinary draft may take its layout.
    if (edited.snapshot.fields.layout === pageLayouts.home) {
      throw new WorkingAggregateConflictError("IDENTITY_CONFLICT");
    }

    return;
  }

  if (edited.snapshot.fields.layout !== pageLayouts.home) {
    throw new WorkingAggregateConflictError("IDENTITY_CONFLICT");
  }

  const intent = command.edit.publicationIntent;

  if (
    command.operation === "UNPUBLISH" ||
    (intent?.action === "CHANGE" && intent.status === "DRAFT")
  ) {
    throw new WorkingAggregateConflictError("PROTECTED_HOMEPAGE_STATUS");
  }
}

export function withCommandReceipt(
  aggregate: WorkingAggregate,
  command: WorkingAggregateSaveCommand,
  actor: ContentActor,
  current: DraftState,
): WorkingAggregate {
  return WorkingAggregateSchema.parse({
    ...aggregate,
    receipt: {
      operation: command.operation,
      requestId: command.requestId,
      actorId: actor.id,
      pinnedVersion:
        command.operation === "EXECUTE"
          ? current.aggregate.release?.pinnedVersion
          : current.version,
      acceptedAt: new Date().toISOString(),
      ...(command.operation === "SCHEDULE" &&
      current.aggregate.release?.state === "PENDING"
        ? { supersededReleaseId: current.aggregate.release.id }
        : {}),
    },
  });
}

/**
 * Every draft save that changes revision-managed content adds a revision in this transaction.
 * A restore always adds one, even when it restores the content that is already latest.
 */
export async function recordDraftRevision(
  tx: Prisma.TransactionClient,
  input: {
    operation: WorkingAggregateSaveCommand["operation"];
    actorId: string;
    source: LockedSource;
    aggregate: WorkingAggregate;
  },
): Promise<number> {
  const { aggregate, source } = input;

  await recordPageRevision(tx, {
    pageId: source.id,
    actorId: input.actorId,
    fields: {
      title: aggregate.snapshot.fields.title,
      slug: aggregate.snapshot.fields.slug,
      excerpt: aggregate.snapshot.fields.excerpt,
      content: aggregate.snapshot.fields.content,
      layout: aggregate.snapshot.fields.layout,
      editorialLabel: aggregate.snapshot.fields.editorialLabel,
      homepageComposition: aggregate.snapshot.fields.homepageComposition,
      pageDocument: aggregate.rawPageDocument,
      taxonomies: {
        tagIds: aggregate.snapshot.relationships.tagIds,
        categoryIds: aggregate.snapshot.relationships.categoryIds,
      },
    },
    status: "DRAFT",
    publishedAt: null,
    workingVersion: source.workingVersion,
    note: input.operation ?? null,
    force:
      input.operation === "RESTORE" || input.operation === "RESTORE_LEGACY",
  });

  const fence = await tx.nPContentFence.findUniqueOrThrow({
    where: { pageId: source.id },
  });

  return fence.version;
}

export async function insertWorkingRevision(
  tx: Prisma.TransactionClient,
  input: {
    revisionId: string;
    pageId: string;
    version: number;
    sourceVersion: number;
    requestId: string;
    requestHash: string;
    aggregate: WorkingAggregate;
    edges: ReturnType<typeof mapEditorialReferenceEdges>["edges"];
  },
) {
  const { revisionId, edges } = input;

  await tx.$executeRaw`INSERT INTO "NPWorkingRevision"
      (id, "pageId", version, "sourceVersion", "requestId", "requestHash", aggregate)
      VALUES (${revisionId}::uuid, ${input.pageId}, ${input.version}, ${input.sourceVersion},
        ${input.requestId}::uuid, ${input.requestHash}, ${JSON.stringify(input.aggregate)}::jsonb)`;

  for (const id of [
    ...new Set(edges.media.map((edge) => edge.mediaId)),
  ].sort()) {
    await tx.$executeRaw`INSERT INTO "NPWorkingMedia" VALUES (${revisionId}::uuid, ${id})`;
  }

  for (const id of [
    ...new Set(edges.taxonomies.map((edge) => edge.taxonomyId)),
  ].sort()) {
    await tx.$executeRaw`INSERT INTO "NPWorkingTaxonomy" VALUES (${revisionId}::uuid, ${id})`;
  }

  for (const id of [
    ...new Set(edges.pages.map((edge) => edge.targetPageId)),
  ].sort()) {
    await tx.$executeRaw`INSERT INTO "NPWorkingPage" VALUES (${revisionId}::uuid, ${id})`;
  }
}
