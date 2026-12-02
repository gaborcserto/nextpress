import { Client } from "pg";
import { afterAll, beforeAll, onTestFinished } from "vitest";

import { disposableDatabaseName } from "./disposable-database";
import { verifyDisposableDatabase } from "./docker-database";

const url = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
let db: typeof import("@nextpress/db/src/client").prisma;
let fence: typeof import("../services/legacy-backfill/legacy-backfill-fence.server");
let persistence: typeof import("../services/legacy-backfill/legacy-backfill-persistence.server");
let backfill: typeof import("../services/legacy-backfill/legacy-content-backfill.server");
let execution: typeof import("../services/legacy-backfill/legacy-backfill-execution.server");
let writerOwnership: typeof import("../services/legacy-writer-ownership.server");
const prefix = "b053-";

async function seed(name: string) {
  return db.page.create({
    data: {
      id: prefix + name,
      type: "PAGE",
      title: "Original",
      slug: prefix + name,
      content: "Retained public bytes",
      status: "PUBLISHED",
      publishedAt: new Date("2020-01-01T00:00:00Z"),
    },
  });
}

async function connect() {
  const client = new Client({ connectionString: url });
  onTestFinished(() => closeConnection(client));
  await client.connect();

  return client;
}

const closedConnections = new WeakSet<Client>();

async function closeConnection(client: Client) {
  if (!closedConnections.has(client)) {
    closedConnections.add(client);
    await client.end();
  }
}

async function acquireOwnership() {
  const ownership = await fence.acquireBackfillOwnership(db);
  onTestFinished(async () => {
    const current = await db.legacyBackfillFence.findUnique({
      where: { id: 1 },
    });

    if (
      current?.owner === ownership.owner &&
      current.generation === ownership.generation
    ) {
      await fence.releaseBackfillOwnership(db, ownership);
    }
  });

  return ownership;
}

async function waitForBlockedGate(waiters = 1) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const [row] = await db.$queryRaw<
      { count: number }[]
    >`SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;

    if (row && row.count >= waiters) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error("Expected a database-blocked coordination attempt");
}

export function useLegacyFenceDatabase() {
  beforeAll(async () => {
    const name = disposableDatabaseName(
      url,
      process.env.DATABASE_URL,
      "content",
    );
    const candidate = (await import("@nextpress/db/src/client")).prisma;
    await verifyDisposableDatabase(name, candidate);
    db = candidate;
    fence =
      await import("../services/legacy-backfill/legacy-backfill-fence.server");
    persistence =
      await import("../services/legacy-backfill/legacy-backfill-persistence.server");
    backfill =
      await import("../services/legacy-backfill/legacy-content-backfill.server");
    execution =
      await import("../services/legacy-backfill/legacy-backfill-execution.server");
    writerOwnership =
      await import("../services/legacy-writer-ownership.server");
  });

  afterAll(async () => {
    if (db) {
      await db.$disconnect();
    }
  });
}

export {
  url,
  db,
  fence,
  persistence,
  backfill,
  execution,
  writerOwnership,
  prefix,
  seed,
  connect,
  closeConnection,
  acquireOwnership,
  waitForBlockedGate,
};
