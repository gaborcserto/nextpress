import { describe, expect, it, vi } from "vitest";

import {
  actor,
  db,
  url,
  seed,
  command,
  saveDisposableWorkingAggregate,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)(
  "Private draft readiness inventory and rehearsal admission",
  () => {
    useWorkingAggregateDatabase();

    it("refuses rehearsal under the schema-create-capable harness role", async () => {
      const { requirePrivateDraftAdmission, PrivateDraftUnavailableError } =
        await import("../services/private-draft-admission.server");

      const [privileges] = await db.$queryRaw<
        { canCreateInPublicSchema: boolean }[]
      >`
        SELECT has_schema_privilege('public', 'CREATE') AS "canCreateInPublicSchema"`;
      expect(privileges?.canCreateInPublicSchema).toBe(true);
      vi.stubEnv("NEXTPRESS_PRIVATE_DRAFT_REHEARSAL", "enabled");

      try {
        await expect(requirePrivateDraftAdmission(db)).rejects.toBeInstanceOf(
          PrivateDraftUnavailableError,
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("reconciles deterministically beyond the first 100 records without changing stored content", async ({
      onTestFinished,
    }) => {
      const { reconcilePrivateDraftReadiness } =
        await import("../services/private-draft-readiness.server");
      const page = await seed();
      await saveDisposableWorkingAggregate(db, await command(page.id), actor);
      const earlierPages = Array.from({ length: 100 }, (_, index) => {
        const id = "000-readiness-" + page.id + "-" + index;

        return {
          id,
          slug: id,
          type: "PAGE" as const,
          title: "Earlier readiness record",
          content: "",
        };
      });
      const earlierIds = earlierPages.map(({ id }) => id);
      onTestFinished(async () => {
        await db.page.deleteMany({ where: { id: { in: earlierIds } } });
      });
      await db.page.createMany({ data: earlierPages });

      const snapshot = async () => ({
        page: await db.page.findUnique({ where: { id: page.id } }),
        history: await db.nPWorkingRevision.count(),
        shadow: await db.contentEditorialState.count(),
      });
      const before = await snapshot();

      const first = await reconcilePrivateDraftReadiness(db);
      expect(first.records).toHaveLength(100);
      expect(first.records.some(({ id }) => id === page.id)).toBe(false);
      expect(first).toMatchObject({
        complete: false,
        clean: false,
        deploymentReady: false,
        nextCursor: first.records.at(-1)?.id,
      });
      expect(first.nextCursor).not.toBeNull();
      expect(await reconcilePrivateDraftReadiness(db)).toEqual(first);

      const cohort = await reconcilePrivateDraftReadiness(db, { limit: 1 });
      expect(cohort.records).toEqual(first.records.slice(0, 1));
      expect(cohort).toMatchObject({
        complete: false,
        clean: false,
        deploymentReady: false,
        nextCursor: first.records[0]?.id,
      });
      const next = await reconcilePrivateDraftReadiness(db, {
        limit: 1,
        afterId: cohort.nextCursor,
      });
      expect(next.records).toEqual(first.records.slice(1, 2));
      expect(next.complete).toBe(false);

      let cursor = first.nextCursor;
      let targetPage;

      // Follow the service's keyset cursor, even when other suites retain rows.
      while (cursor) {
        const result = await reconcilePrivateDraftReadiness(db, {
          afterId: cursor,
        });

        if (result.records.some(({ id }) => id === page.id)) {
          targetPage = result;
          break;
        }

        expect(result.nextCursor).not.toBe(cursor);
        cursor = result.nextCursor;
      }

      expect(
        targetPage?.records.find(({ id }) => id === page.id),
      ).toMatchObject({
        id: page.id,
        kind: "PAGE",
        enrollmentState: "absent",
        privateVersions: 1,
        issues: [],
      });
      expect(await snapshot()).toEqual(before);

      await db.page.update({
        where: { id: page.id },
        data: { title: "Legacy update" },
      });
      const drifted = await reconcilePrivateDraftReadiness(db, {
        afterId: cursor,
      });
      expect(
        drifted.records.find(({ id }) => id === page.id)?.issues,
      ).toContain("PRIVATE:SOURCE_DRIFT");
    });
  },
);
