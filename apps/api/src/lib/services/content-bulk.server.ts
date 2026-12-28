import {
  ContentForbiddenError,
  ContentNotFoundError,
  requireContentWrite,
  type ContentActor,
} from "@/lib/auth/content-access";
import {
  getTaxonomiesForPage,
  MediaSelectionError,
  TaxonomyScopeError,
  validateTaxonomyIds,
} from "@/lib/repos";

import { updateContentService } from "./content-mutations.server";
import {
  isProtectedSystemPage,
  PageConflictError,
  PageValidationError,
} from "./content.shared";

import type {
  BulkContentCommand,
  BulkContentResult,
} from "@nextpress/shared/api-contracts";

type BulkItem = BulkContentCommand["items"][number];
type BulkOutcome = "updated" | "unchanged";

class BulkItemFailure extends Error {
  constructor(public code: "conflict" | "protected") {
    super(code);
    this.name = "BulkItemFailure";
  }
}

/**
 * Apply one bulk command to the selected items of a single list. Every item
 * runs through the same authorization, optimistic version check, publication
 * rules and tag validation as a single update. Each item is applied on its
 * own, so a domain failure is reported for that item and the rest continue.
 * Unexpected errors abort the request instead of being reported as item results.
 */
export async function applyBulkContentService(
  kind: "PAGE" | "POST",
  command: BulkContentCommand,
  actor: ContentActor,
): Promise<BulkContentResult> {
  if (command.action === "addTag") {
    if (kind !== "POST") {
      throw new PageValidationError([
        { path: "action", message: "Only Posts can receive tags" },
      ]);
    }

    await validateTaxonomyIds([command.tagId], "TAG");
  }

  const results: BulkContentResult["results"] = [];

  for (const item of command.items) {
    results.push(await applyBulkItem(kind, command, item, actor));
  }

  return { results };
}

async function applyBulkItem(
  kind: "PAGE" | "POST",
  command: BulkContentCommand,
  item: BulkItem,
  actor: ContentActor,
): Promise<BulkContentResult["results"][number]> {
  try {
    const outcome = await runBulkItem(kind, command, item, actor);

    return { id: item.id, outcome };
  } catch (error) {
    const code = bulkFailureCode(error);

    if (!code) {
      throw error;
    }

    return { id: item.id, outcome: "failed", code };
  }
}

async function runBulkItem(
  kind: "PAGE" | "POST",
  command: BulkContentCommand,
  item: BulkItem,
  actor: ContentActor,
): Promise<BulkOutcome> {
  const current = await requireContentWrite(item.id, actor, kind);

  if (current.workingVersion !== item.expectedVersion) {
    throw new BulkItemFailure("conflict");
  }

  if (command.action === "publish") {
    if (current.status === "PUBLISHED") {
      return "unchanged";
    }

    await updateContentService(
      kind,
      item.id,
      { expectedVersion: item.expectedVersion, status: "PUBLISHED" },
      actor,
    );

    return "updated";
  }

  if (command.action === "draft") {
    if (isProtectedSystemPage(current.layout)) {
      throw new BulkItemFailure("protected");
    }

    if (current.status === "DRAFT") {
      return "unchanged";
    }

    await updateContentService(
      kind,
      item.id,
      { expectedVersion: item.expectedVersion, status: "DRAFT" },
      actor,
    );

    return "updated";
  }

  return addTagToBulkItem(kind, item, command, actor);
}

async function addTagToBulkItem(
  kind: "PAGE" | "POST",
  item: BulkItem,
  command: Extract<BulkContentCommand, { action: "addTag" }>,
  actor: ContentActor,
): Promise<BulkOutcome> {
  const tagIds = (await getTaxonomiesForPage(item.id, "TAG")).map(
    ({ id }) => id,
  );

  if (tagIds.includes(command.tagId)) {
    return "unchanged";
  }

  await updateContentService(
    kind,
    item.id,
    {
      expectedVersion: item.expectedVersion,
      tagIds: [...tagIds, command.tagId],
    },
    actor,
  );

  return "updated";
}

/** Domain outcomes that are reported per item; anything else is not an item result. */
function bulkFailureCode(error: unknown): string | null {
  if (error instanceof BulkItemFailure) {
    return error.code;
  }

  if (error instanceof ContentForbiddenError) {
    return "forbidden";
  }

  if (error instanceof ContentNotFoundError) {
    return "notFound";
  }

  if (error instanceof PageConflictError) {
    return error.code ?? "conflict";
  }

  if (
    error instanceof PageValidationError ||
    error instanceof TaxonomyScopeError ||
    error instanceof MediaSelectionError
  ) {
    return "validation";
  }

  return null;
}
