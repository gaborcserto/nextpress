import { randomUUID } from "node:crypto";
import { afterAll, beforeAll } from "vitest";

import { disposableDatabaseName } from "./disposable-database";
import { verifyDisposableDatabase } from "./docker-database";

const url = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
let db: typeof import("@nextpress/db/src/client").prisma;
let loadDisposableWorkingAggregate: typeof import("./working-aggregate-persistence").loadDisposableWorkingAggregate;
let saveDisposableWorkingAggregate: typeof import("./working-aggregate-persistence").saveDisposableWorkingAggregate;
const actor = { id: "verification", role: "ADMIN" as const };
const prefix = `np-working-${randomUUID()}`;

async function seed(type: "PAGE" | "POST" = "PAGE") {
  return db.page.create({
    data: {
      type,
      title: "Public title",
      slug: `${prefix}-${randomUUID()}`,
      content: "Historical bytes",
      status: "PUBLISHED",
      publishedAt: new Date("2020-01-01T00:00:00Z"),
      layout: "EVENT_PAGE",
      eventLocation: "Historical location",
      inHeaderMenu: true,
    },
  });
}

async function command(pageId: string) {
  const current = await loadDisposableWorkingAggregate(db, pageId, actor);

  return {
    pageId,
    requestId: randomUUID(),
    expectedDraftVersion: current.version,
    expectedSourceVersion: current.sourceVersion,
    edit: {
      expectedVersion: current.aggregate.baseVersion,
      expectedFingerprint: current.aggregate.baseFingerprint,
      patch: { title: "Private title" },
    },
  };
}

export function useWorkingAggregateDatabase() {
  beforeAll(async () => {
    const name = disposableDatabaseName(
      url,
      process.env.DATABASE_URL,
      "content",
    );
    db = (await import("@nextpress/db/src/client")).prisma;
    await verifyDisposableDatabase(name, db);
    await db.user.upsert({
      where: { id: actor.id },
      create: { id: actor.id, name: "Working aggregate test actor" },
      update: {},
    });
    ({ loadDisposableWorkingAggregate, saveDisposableWorkingAggregate } =
      await import("./working-aggregate-persistence"));
  });

  afterAll(async () => {
    // The guarded runner owns destruction of this entire cluster, including retained history.
    await db?.$disconnect();
  });
}

export {
  prefix,
  actor,
  db,
  url,
  seed,
  command,
  loadDisposableWorkingAggregate,
  saveDisposableWorkingAggregate,
};
