import "server-only";

import { pageLayouts } from "@nextpress/shared/content";
import { documentMime } from "@nextpress/shared/media";

import { WorkingAggregateConflictError } from "./working-aggregate";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

import type { WorkingAggregate } from "@/lib/validation/working-aggregate";

import type { mapEditorialReferenceEdges } from "./editorial-mapping";

export type EditorialReferenceEdges = ReturnType<
  typeof mapEditorialReferenceEdges
>["edges"];

export type ReferenceScope = {
  actorId: string;
  layout: WorkingAggregate["snapshot"]["fields"]["layout"];
  /** Authors may reference only their own uploads, plus media the stored draft already holds. */
  restrictNewMedia: boolean;
  retainedMedia: Set<string>;
};

/**
 * Lock and verify every media item, taxonomy and page the draft references.
 * Kind mismatches and missing rows read as reference conflicts.
 */
export async function assertEditorialReferences(
  tx: Prisma.TransactionClient,
  edges: EditorialReferenceEdges,
  scope: ReferenceScope,
) {
  await assertMediaReferences(tx, edges, scope);
  await assertTaxonomyReferences(tx, edges, scope.layout);
  await assertPageReferences(tx, edges);
}

async function assertMediaReferences(
  tx: Prisma.TransactionClient,
  edges: EditorialReferenceEdges,
  scope: ReferenceScope,
) {
  for (const id of [
    ...new Set(edges.media.map((edge) => edge.mediaId)),
  ].sort()) {
    const found = await tx.$queryRaw<
      { mime: string; uploadedById: string | null }[]
    >`SELECT mime, "uploadedById" FROM "Media" WHERE id = ${id} FOR KEY SHARE NOWAIT`;
    const asset = found[0];

    if (
      !asset ||
      (scope.restrictNewMedia &&
        asset.uploadedById !== scope.actorId &&
        !scope.retainedMedia.has(id)) ||
      edges.media.some(
        (edge) =>
          edge.mediaId === id &&
          (edge.path.endsWith(".documentId") ||
            edge.path.startsWith("content.document.") ||
            edge.path.startsWith("excerpt.document.")) !==
            (asset.mime === documentMime),
      )
    ) {
      throw new WorkingAggregateConflictError("REFERENCE_CONFLICT");
    }
  }
}

async function assertTaxonomyReferences(
  tx: Prisma.TransactionClient,
  edges: EditorialReferenceEdges,
  layout: WorkingAggregate["snapshot"]["fields"]["layout"],
) {
  for (const id of [
    ...new Set(edges.taxonomies.map((edge) => edge.taxonomyId)),
  ].sort()) {
    const found = await tx.$queryRaw<
      { type: string }[]
    >`SELECT type FROM "Taxonomy" WHERE id = ${id} FOR SHARE NOWAIT`;

    if (
      !found[0] ||
      edges.taxonomies.some(
        (edge) =>
          edge.taxonomyId === id &&
          (edge.usage === "LISTING"
            ? layout === pageLayouts.posts && found[0]?.type !== "TAG"
            : edge.usage !== found[0]?.type),
      )
    ) {
      throw new WorkingAggregateConflictError("REFERENCE_CONFLICT");
    }
  }
}

async function assertPageReferences(
  tx: Prisma.TransactionClient,
  edges: EditorialReferenceEdges,
) {
  for (const id of [
    ...new Set(edges.pages.map((edge) => edge.targetPageId)),
  ].sort()) {
    const found = await tx.$queryRaw<
      unknown[]
    >`SELECT id FROM "Page" WHERE id = ${id} FOR KEY SHARE NOWAIT`;

    if (found.length !== 1) {
      throw new WorkingAggregateConflictError("REFERENCE_CONFLICT");
    }
  }
}
