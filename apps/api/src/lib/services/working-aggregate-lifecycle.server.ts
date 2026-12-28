import "server-only";

import {
  ContentNotFoundError,
  type ContentActor,
} from "@/lib/auth/content-access";
import { PublicationFieldsSchema } from "@/lib/validation/page";
import {
  type WorkingAggregateSaveSchema,
  WorkingAggregateSchema,
  type WorkingAggregate,
} from "@/lib/validation/working-aggregate";

import {
  availableTaxonomies,
  recordedTaxonomies,
} from "./page-revisions.server";
import {
  restoreLegacyWorkingAggregate,
  assertWorkingAggregateBase,
  WorkingAggregateConflictError,
} from "./working-aggregate";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type { z } from "zod";

import type { LockedSource } from "./working-aggregate-locks.server";

export type WorkingAggregateSaveCommand = z.infer<
  typeof WorkingAggregateSaveSchema
>;

type LifecycleInput = {
  command: WorkingAggregateSaveCommand;
  actor: ContentActor;
  source: LockedSource;
  currentVersion: number;
  aggregate: WorkingAggregate;
};

/**
 * Apply the operation-specific change to the edited draft. Operations that
 * only save draft content leave the aggregate unchanged.
 */
export async function applyCommandOperation(
  tx: Prisma.TransactionClient,
  input: LifecycleInput,
): Promise<WorkingAggregate> {
  switch (input.command.operation) {
    case "SCHEDULE":
      return scheduleRelease(
        input.aggregate,
        input.command,
        input.actor,
        input.currentVersion,
      );
    case "CANCEL_SCHEDULE":
      return cancelRelease(input.aggregate);
    case "EXECUTE":
      return executePinnedRelease(tx, input);
    case "RESTORE":
      return restoreDraftContent(tx, input);
    case "RESTORE_LEGACY":
      return restoreLegacyDraft(tx, input);
    default:
      return input.aggregate;
  }
}

function scheduleRelease(
  aggregate: WorkingAggregate,
  command: WorkingAggregateSaveCommand,
  actor: ContentActor,
  pinnedVersion: number,
): WorkingAggregate {
  PublicationFieldsSchema.parse(aggregate.snapshot.fields);

  if (
    Date.parse(command.scheduledFor ?? "") <= Date.now() ||
    !actor.role ||
    actor.role === "SUBSCRIBER"
  ) {
    throw new WorkingAggregateConflictError("PUBLICATION_COMMAND_CONFLICT");
  }

  return {
    ...aggregate,
    release: {
      id: command.requestId,
      pinnedVersion,
      actorId: actor.id,
      actorRole: actor.role,
      scheduledFor: new Date(command.scheduledFor ?? "").toISOString(),
      state: "PENDING",
    },
  };
}

function cancelRelease(aggregate: WorkingAggregate): WorkingAggregate {
  if (aggregate.release?.state !== "PENDING") {
    throw new WorkingAggregateConflictError("SCHEDULE_CONFLICT");
  }

  return {
    ...aggregate,
    release: { ...aggregate.release, state: "CANCELLED" },
  };
}

/** Publishing a release uses the exact snapshot pinned when it was scheduled. */
async function executePinnedRelease(
  tx: Prisma.TransactionClient,
  input: LifecycleInput,
): Promise<WorkingAggregate> {
  const release = input.aggregate.release;

  if (
    !release ||
    release.state !== "PENDING" ||
    release.actorId !== input.actor.id ||
    release.actorRole !== input.actor.role ||
    Date.parse(release.scheduledFor) > Date.now()
  ) {
    throw new WorkingAggregateConflictError("SCHEDULE_CONFLICT");
  }

  const pinned = await tx.nPWorkingRevision.findUnique({
    where: {
      pageId_version: {
        pageId: input.command.pageId,
        version: release.pinnedVersion,
      },
    },
  });

  if (!pinned) {
    throw new WorkingAggregateConflictError("SCHEDULE_CONFLICT");
  }

  const accepted = WorkingAggregateSchema.parse(pinned.aggregate);
  assertWorkingAggregateBase(accepted, input.source);

  return { ...accepted, release };
}

async function restoreDraftContent(
  tx: Prisma.TransactionClient,
  input: LifecycleInput,
): Promise<WorkingAggregate> {
  const historical = await tx.nPWorkingRevision.findUnique({
    where: {
      pageId_version: {
        pageId: input.command.pageId,
        version: input.command.restoreVersion ?? 0,
      },
    },
    select: { aggregate: true },
  });

  if (!historical) {
    throw new ContentNotFoundError();
  }

  const restored = WorkingAggregateSchema.parse(historical.aggregate);

  if (
    restored.pageId !== input.source.id ||
    restored.kind !== input.source.type ||
    restored.ownerId !== input.source.authorId
  ) {
    throw new WorkingAggregateConflictError("IDENTITY_CONFLICT");
  }

  // Restore content only. Historical base tokens and publication intent
  // must never replace the currently authorized baseline.
  // Tags and categories that were deleted since the revision are dropped, never recreated.
  const relationships = await availableTaxonomies(
    tx,
    restored.snapshot.relationships,
  );

  return WorkingAggregateSchema.parse({
    ...input.aggregate,
    snapshot: {
      ...restored.snapshot,
      relationships: { ...restored.snapshot.relationships, ...relationships },
    },
    rawPageDocument: restored.rawPageDocument,
    publicationIntent: { action: "PRESERVE" },
  });
}

async function restoreLegacyDraft(
  tx: Prisma.TransactionClient,
  input: LifecycleInput,
): Promise<WorkingAggregate> {
  const historical = await tx.pageRevision.findFirst({
    where: {
      id: input.command.legacyRevisionId,
      pageId: input.command.pageId,
    },
  });

  if (!historical) {
    throw new ContentNotFoundError();
  }

  const recorded = recordedTaxonomies(historical.taxonomies);

  return restoreLegacyWorkingAggregate(
    input.aggregate,
    historical,
    recorded ? await availableTaxonomies(tx, recorded) : null,
  );
}
