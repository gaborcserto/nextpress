import "server-only";

import {
  contentWriteWhere,
  ContentForbiddenError,
  ContentNotFoundError,
  type ContentActor,
} from "@/lib/auth/content-access";

import { WorkingAggregateConflictError } from "./working-aggregate";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

/**
 * Lock the source page and its writer fence, then read the locked page.
 * Every working-aggregate write and read starts here, so the fence version it
 * returns is the source version the draft is checked against.
 */
export async function lockSource(
  tx: Prisma.TransactionClient,
  pageId: string,
  actor: ContentActor,
) {
  const scope = contentWriteWhere(actor);

  const [policy] = await tx.$queryRaw<{ ready: boolean }[]>`
    SELECT count(*) = 26 AS ready FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND t.tgenabled = 'A' AND NOT t.tgisinternal AND (
      (c.relname IN ('Page','PageRevision','PageOnTaxonomy','PageMedia') AND t.tgname = 'private_source_mutation') OR
      (c.relname = 'Page' AND t.tgname = 'private_source_insert') OR
      (c.relname IN ('NPWorkingRevision','NPWorkingMedia','NPWorkingTaxonomy','NPWorkingPage') AND t.tgname IN ('private_history_immutable','private_maintenance_guard')) OR
      (c.relname = 'Taxonomy' AND t.tgname = 'private_taxonomy_type') OR
      (c.relname IN ('Page','PageRevision','PageOnTaxonomy','PageMedia','Media','Taxonomy','User') AND t.tgname = 'legacy_backfill_guard') OR
      (c.relname IN ('Page','PageRevision','PageOnTaxonomy','PageMedia') AND t.tgname = 'private_source_no_truncate') OR
      (c.relname = 'NPContentFence' AND t.tgname = 'private_fence_retained'))`;

  if (!policy?.ready) {
    throw new WorkingAggregateConflictError("WRITER_FENCE_UNAVAILABLE");
  }

  // Same shared maintenance gate as the legacy statement guards; never take its exclusive side.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(71520260503::bigint)`;
  const maintenance = await tx.$queryRaw<{ available: boolean }[]>`
    SELECT (owner IS NULL AND NOT EXISTS (
      SELECT 1 FROM "ContentEditorialState" WHERE "enrollmentState" <> 'SHADOW'
    )) AS available FROM "LegacyBackfillFence" WHERE id = 1 FOR SHARE`;

  if (maintenance.length !== 1 || !maintenance[0]?.available) {
    throw new WorkingAggregateConflictError("MAINTENANCE_CONFLICT");
  }

  const fences = await tx.$queryRaw<{ version: number }[]>`
    SELECT version FROM "NPContentFence" WHERE "pageId" = ${pageId} FOR UPDATE`;

  if (fences.length !== 1 || !fences[0]) {
    throw new ContentNotFoundError();
  }

  // Legacy writers can already hold a Page/target row before reaching their
  // NOWAIT fence trigger. Never wait in the inverse direction here.
  await tx.$queryRaw`SELECT id FROM "Page" WHERE id = ${pageId} FOR SHARE NOWAIT`;
  const source = await tx.page.findFirst({
    where: { id: pageId, ...scope },
    include: { taxonomies: { include: { taxonomy: true } }, gallery: true },
  });

  if (!source) {
    throw new ContentNotFoundError();
  }

  return { source, sourceVersion: fences[0].version };
}

export type LockedSource = Awaited<ReturnType<typeof lockSource>>["source"];

/** Publication commands require the publishing role to be confirmed in the database, not only in the session. */
export async function lockPublicationActor(
  tx: Prisma.TransactionClient,
  actor: ContentActor,
) {
  const [privileges] = await tx.$queryRaw<{ ready: boolean }[]>`
    SELECT has_table_privilege('"PageRevision"', 'INSERT') AND
      has_table_privilege('"PageOnTaxonomy"', 'INSERT') AND
      has_table_privilege('"PageOnTaxonomy"', 'DELETE') AND
      has_function_privilege('public.np_lock_publication_actor(text)', 'EXECUTE') AND
      (SELECT bool_and(has_column_privilege('"Page"', column_name, 'UPDATE'))
        FROM unnest(ARRAY['title','slug','content','excerpt','layout','listingTaxonomyId','pageDocument',
          'inHeaderMenu','inFooterMenu','status','publishedAt','workingVersion','updatedAt']) AS column_name)
      AS ready`;

  if (!privileges?.ready) {
    throw new WorkingAggregateConflictError(
      "PUBLICATION_PRIVILEGES_UNAVAILABLE",
    );
  }

  const roles = await tx.$queryRaw<{ name: string }[]>`
    SELECT name FROM public.np_lock_publication_actor(${actor.id})`;

  if (!roles[0] || roles[0].name !== actor.role) {
    throw new ContentForbiddenError();
  }

  contentWriteWhere(actor);
}
