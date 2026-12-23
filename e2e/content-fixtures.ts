import assert from "node:assert/strict";

type DatabaseClient = Awaited<
  typeof import("@nextpress/db/src/client")
>["prisma"];

// Records whose stored content is not a canonical rich document. The public and Admin
// readers must show them as literal text, so these rows keep those formats in the E2E database.
const rawFormatRecords = [
  [
    "slate-format-page",
    "PAGE",
    '[{"type":"paragraph","children":[{"text":"Legacy Slate body"}]}]',
  ],
  ["literal-text-post", "POST", "Legacy literal <script>text</script> body"],
  ["empty-content-page", "PAGE", ""],
] as const;

async function prepareContentFixtures() {
  assertDisposableDatabase();
  const { prisma } = await import("@nextpress/db/src/client");
  const { ensureDemoContent } = await import("@nextpress/db/src/demo-content");

  try {
    await insertPostsNavigationLink(prisma);
    await ensureDemoContent(prisma);
    await insertRawFormatRecords(prisma);
    console.log(`Prepared ${await prisma.page.count()} E2E content records`);
  } finally {
    await prisma.$disconnect();
  }
}

function assertDisposableDatabase() {
  const url = new URL(process.env.DATABASE_URL ?? "");

  if (
    url.hostname !== "localhost" ||
    url.port !== "55441" ||
    url.pathname !== "/nextpress_e2e"
  ) {
    throw new Error("E2E content fixtures require the disposable E2E database");
  }
}

// The public navigation tests expect a Posts link. Installation keeps the header to the Homepage, so the E2E setup adds the link explicitly.
async function insertPostsNavigationLink(prisma: DatabaseClient) {
  await prisma.$executeRaw`
    INSERT INTO "NavigationItem" ("menuId", "id", "position", "kind", "value", "label")
    VALUES ('initial-header', 'posts', 1, 'internal', '/posts', '')
    ON CONFLICT ("menuId", "id") DO NOTHING`;
}

async function insertRawFormatRecords(prisma: DatabaseClient) {
  for (const [id, type, content] of rawFormatRecords) {
    await prisma.$executeRaw`
      INSERT INTO "Page" (id,type,status,slug,title,content,excerpt,"publishedAt","updatedAt")
      VALUES (${id},${type}::"PageType",'PUBLISHED',${id},${id},${content},NULL,'2025-01-01',NOW())
      ON CONFLICT (id) DO NOTHING`;
  }

  assert.ok(
    (await prisma.page.count({
      where: { id: { in: rawFormatRecords.map(([id]) => id) } },
    })) === rawFormatRecords.length,
  );
}

prepareContentFixtures().catch((error: unknown) => {
  console.error("E2E content fixtures failed", error);
  process.exitCode = 1;
});
