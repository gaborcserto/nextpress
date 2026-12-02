import { describe, expect, it } from "vitest";

import {
  acquireOwnership,
  url,
  db,
  fence,
  persistence,
  execution,
  writerOwnership,
  seed,
  connect,
  useLegacyFenceDatabase,
} from "./legacy-backfill-fence-fixtures";

describe.skipIf(!url)("Legacy backfill fenced ownership and preflight", () => {
  useLegacyFenceDatabase();

  it("seals ownership without altering public projections and safely returns it to legacy", async () => {
    const page = await seed("sealed");
    let ownership = await acquireOwnership();
    await persistence.persistFencedLegacyPage(db, page.id, ownership);
    await writerOwnership.transitionLegacyOwnership(
      db,
      ownership,
      page.id,
      "READY",
    );
    await fence.releaseBackfillOwnership(db, ownership);

    try {
      const client = await connect();
      await expect(
        client.query("UPDATE \"Page\" SET slug=$1,status='DRAFT' WHERE id=$2", [
          "stale",
          page.id,
        ]),
      ).rejects.toMatchObject({ code: "P5503" });
      await expect(
        client.query('DELETE FROM "PageOnTaxonomy"'),
      ).rejects.toMatchObject({ code: "P5503" });
      await expect(
        client.query('UPDATE "PageMedia" SET sort=sort+1'),
      ).rejects.toMatchObject({ code: "P5503" });
      expect(await db.page.findUnique({ where: { id: page.id } })).toEqual(
        page,
      );
    } finally {
      ownership = await acquireOwnership();
      await writerOwnership.transitionLegacyOwnership(
        db,
        ownership,
        page.id,
        "SHADOW",
      );
      await fence.releaseBackfillOwnership(db, ownership);
    }

    await db.page.update({
      where: { id: page.id },
      data: { title: "Legacy resumed" },
    });
  });

  it("refuses ownership transfer after editorial mutation and retains READY on failed return", async () => {
    const page = await seed("return-conflict");
    const ownership = await acquireOwnership();

    try {
      await persistence.persistFencedLegacyPage(db, page.id, ownership);
      await writerOwnership.transitionLegacyOwnership(
        db,
        ownership,
        page.id,
        "READY",
      );
      await db.contentDraft.update({
        where: { pageId: page.id },
        data: { draftVersion: 1 },
      });
      await expect(
        writerOwnership.transitionLegacyOwnership(
          db,
          ownership,
          page.id,
          "SHADOW",
        ),
      ).rejects.toMatchObject({ code: "OWNERSHIP_PARITY_REQUIRED" });
      expect(
        (
          await db.contentEditorialState.findUniqueOrThrow({
            where: { pageId: page.id },
          })
        ).enrollmentState,
      ).toBe("READY");
    } finally {
      await db.contentDraft.update({
        where: { pageId: page.id },
        data: { draftVersion: 0 },
      });
      await writerOwnership.transitionLegacyOwnership(
        db,
        ownership,
        page.id,
        "SHADOW",
      );
      await fence.releaseBackfillOwnership(db, ownership);
    }
  });

  it("fails preflight when the ownership migration is rolled back", async () => {
    await execution.preflightLegacyExecution(db);
    const [active] = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "_prisma_migrations"
      WHERE migration_name = '20261116160000_legacy_writer_ownership'
        AND rolled_back_at IS NULL AND finished_at IS NOT NULL
    `;

    if (!active) {
      throw new Error("Missing active writer ownership migration");
    }

    try {
      await db.$executeRaw`UPDATE "_prisma_migrations" SET rolled_back_at = now() WHERE id = ${active.id}`;
      await expect(
        execution.preflightLegacyExecution(db),
      ).rejects.toMatchObject({
        code: "BACKFILL_PREFLIGHT_FAILED",
      });
    } finally {
      await db.$executeRaw`UPDATE "_prisma_migrations" SET rolled_back_at = NULL WHERE id = ${active.id}`;
    }
  });

  it("refuses preflight and fence acquisition when writer coordination is disabled", async () => {
    await execution.preflightLegacyExecution(db);
    await db.$executeRawUnsafe(
      'ALTER TABLE "PageMedia" DISABLE TRIGGER legacy_backfill_guard',
    );

    try {
      await expect(
        execution.preflightLegacyExecution(db),
      ).rejects.toMatchObject({ code: "BACKFILL_PREFLIGHT_FAILED" });
      await expect(fence.acquireBackfillOwnership(db)).rejects.toMatchObject({
        code: "BACKFILL_COORDINATION_UNAVAILABLE",
      });
    } finally {
      await db.$executeRawUnsafe(
        'ALTER TABLE "PageMedia" ENABLE ALWAYS TRIGGER legacy_backfill_guard',
      );
    }
  });

  it("fails preflight without draft insert privileges", async () => {
    await execution.preflightLegacyExecution(db);
    await db.$executeRawUnsafe(
      'REVOKE INSERT ON "ContentDraft" FROM CURRENT_USER',
    );

    try {
      await expect(
        execution.preflightLegacyExecution(db),
      ).rejects.toMatchObject({ code: "BACKFILL_PREFLIGHT_FAILED" });
    } finally {
      await db.$executeRawUnsafe(
        'GRANT INSERT ON "ContentDraft" TO CURRENT_USER',
      );
    }
  });

  it("has one durable owner and rejects stale tokens after release, expiry and takeover", async () => {
    const page = await seed("ownership");

    const outcomes = await Promise.allSettled([
      acquireOwnership(),
      acquireOwnership(),
    ]);
    expect(outcomes.filter((row) => row.status === "fulfilled")).toHaveLength(
      1,
    );
    const winner = outcomes.find((row) => row.status === "fulfilled");

    if (!winner || winner.status !== "fulfilled") {
      throw new Error("Missing owner");
    }

    const old = winner.value;
    await fence.releaseBackfillOwnership(db, old);
    const current = await acquireOwnership();
    let cleanup = current;

    try {
      expect(current.generation).toBeGreaterThan(old.generation);
      await expect(
        persistence.persistFencedLegacyPage(db, page.id, old),
      ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
      await expect(fence.renewBackfillOwnership(db, old)).rejects.toMatchObject(
        { code: "BACKFILL_OWNERSHIP_LOST" },
      );
      await db.$executeRaw`UPDATE "LegacyBackfillFence" SET "expiresAt" = clock_timestamp() - interval '1 second' WHERE id=1`;
      await expect(
        persistence.persistFencedLegacyPage(db, page.id, current),
      ).rejects.toMatchObject({ code: "BACKFILL_OWNERSHIP_LOST" });
      const next = await acquireOwnership();
      cleanup = next;
      expect(next.generation).toBeGreaterThan(current.generation);
      expect(await persistence.persistFencedLegacyPage(db, page.id, next)).toBe(
        "created",
      );
    } finally {
      await fence.releaseBackfillOwnership(db, cleanup);
    }
  });

  it("rejects a configured identity that disagrees with the connected cluster", async () => {
    const original = process.env.NEXTPRESS_BACKFILL_CLUSTER_ID;
    process.env.NEXTPRESS_BACKFILL_CLUSTER_ID = "1";

    try {
      await expect(fence.acquireBackfillOwnership(db)).rejects.toMatchObject({
        code: "BACKFILL_IDENTITY_MISMATCH",
      });
    } finally {
      if (original === undefined) {
        delete process.env.NEXTPRESS_BACKFILL_CLUSTER_ID;
      } else {
        process.env.NEXTPRESS_BACKFILL_CLUSTER_ID = original;
      }
    }
  });
});
