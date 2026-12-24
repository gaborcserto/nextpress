import { pageLayouts } from "@nextpress/shared/content";
import { randomUUID } from "node:crypto";

type TestDatabase = typeof import("@nextpress/db/src/client").prisma;

/**
 * Runs with the Homepage slot free, then restores the Homepage that held it. The existing Homepage
 * moves to a standard page with a unique slug, so the test does not depend on whether another suite
 * created the Homepage first. Homepages created during the run are removed and the original row is
 * restored even when the test fails. The guarded cluster is destroyed at the end of each run.
 */
export async function withVacatedHomepageSlot<T>(
  db: TestDatabase,
  run: () => Promise<T>,
) {
  const holders = await db.page.findMany({
    where: { type: "PAGE", layout: pageLayouts.home },
    select: { id: true, layout: true, slug: true },
  });

  for (const holder of holders) {
    await db.page.update({
      where: { id: holder.id },
      data: { layout: pageLayouts.standard, slug: `vacated-${randomUUID()}` },
    });
  }

  try {
    return await run();
  } finally {
    await removeHomepagesCreatedDuring(db, holders);

    for (const holder of holders) {
      await db.page.update({
        where: { id: holder.id },
        data: { layout: holder.layout, slug: holder.slug },
      });
    }
  }
}

async function removeHomepagesCreatedDuring(
  db: TestDatabase,
  holders: { id: string }[],
) {
  const holderIds = holders.map(({ id }) => id);

  const created = await db.page.findMany({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      id: { notIn: holderIds },
    },
    select: { id: true },
  });

  if (created.length) {
    await db.page.deleteMany({
      where: { id: { in: created.map(({ id }) => id) } },
    });
  }
}
