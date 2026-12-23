import { randomUUID } from "node:crypto";

import { disposableDatabaseName } from "./disposable-database";
import { verifyDisposableDatabase } from "./docker-database";

export type ContentTestDatabase =
  typeof import("@nextpress/db/src/client").prisma;

export const contentTestUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;

/**
 * Each suite file owns a unique slug prefix and actor, so cleanup removes only
 * its own rows even when Vitest runs the files in parallel against one database.
 */
export function createContentTestIdentity() {
  const suffix = randomUUID();

  return {
    suffix,
    slug: `transaction-${suffix}`,
    actor: { id: `content-actor-${suffix}`, role: "ADMIN" as const },
  };
}

export type ContentTestIdentity = ReturnType<typeof createContentTestIdentity>;

export async function openContentTestDatabase(
  identity: ContentTestIdentity,
): Promise<ContentTestDatabase> {
  const expectedName = disposableDatabaseName(
    contentTestUrl,
    process.env.DATABASE_URL,
    "content",
  );
  const candidate = (await import("@nextpress/db/src/client")).prisma;
  await verifyDisposableDatabase(expectedName, candidate);
  await candidate.user.create({
    data: { id: identity.actor.id, name: "Content test actor" },
  });

  return candidate;
}

export async function verifyContentTestDatabase(db: ContentTestDatabase) {
  await verifyDisposableDatabase(
    disposableDatabaseName(contentTestUrl, process.env.DATABASE_URL, "content"),
    db,
  );
}

export async function removeContentTestRows(
  db: ContentTestDatabase,
  identity: ContentTestIdentity,
) {
  await db.page.deleteMany({
    where: { slug: { startsWith: identity.slug } },
  });
  await db.media.deleteMany({ where: { id: { startsWith: identity.slug } } });
  await db.taxonomy.deleteMany({
    where: { slug: { startsWith: identity.slug } },
  });
  await db.user.deleteMany({ where: { id: identity.actor.id } });
  await db.$disconnect();
}
