import { readingMinutesFromContent } from "@nextpress/shared/content";

import { loadApiEnvironment } from "../src/api-environment";
import { formatDatabaseTarget, resolveDatabase } from "../src/database-config";

loadApiEnvironment();
const { target } = resolveDatabase(process.env);
console.info(
  `Reading-time backfill database target: ${formatDatabaseTarget(target)}`,
);

const BATCH_SIZE = 200;

/**
 * Recomputes Page.readingMinutes for every row from its stored content. Rows are walked
 * by id, so the script is idempotent and resumable: re-running it only writes rows whose
 * stored value differs from the current algorithm.
 */
async function backfillReadingMinutes() {
  const { prisma } = await import("../src/client");

  let cursor: string | undefined;
  let scanned = 0;
  let updated = 0;

  try {
    for (;;) {
      const rows = await prisma.page.findMany({
        take: BATCH_SIZE,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        orderBy: { id: "asc" },
        select: { id: true, content: true, readingMinutes: true },
      });

      if (rows.length === 0) {
        break;
      }

      const changes = rows.flatMap((row) => {
        const minutes = readingMinutesFromContent(row.content);

        return minutes === row.readingMinutes
          ? []
          : [{ id: row.id, readingMinutes: minutes }];
      });

      await prisma.$transaction(
        changes.map(({ id, readingMinutes }) =>
          prisma.page.update({
            where: { id },
            data: { readingMinutes },
          }),
        ),
      );

      scanned += rows.length;
      updated += changes.length;
      cursor = rows[rows.length - 1]?.id;
    }
  } finally {
    await prisma.$disconnect();
  }

  console.info(
    `Reading time backfill scanned ${scanned} and updated ${updated} rows.`,
  );
}

backfillReadingMinutes().catch((error: unknown) => {
  console.error("Reading time backfill failed.");
  console.error(error);
  process.exitCode = 1;
});
