import { npm, sql } from "./b04-postgres.processes";

type PrismaClient = typeof import("@nextpress/db/src/client").prisma;

export type SuiteContext = {
  family: "content" | "security";
  prisma: PrismaClient;
  container: string;
  database: string;
  password: string;
  port: number;
  interruption: { checkpoint(): Promise<void> };
};

const mediaDetailsId = "00000000-0000-4000-8000-000000000001";
const workingAggregateSuites = [
  "working-aggregate-persistence",
  "working-aggregate-persistence.history",
  "working-aggregate-persistence.publication",
  "working-aggregate-persistence.readiness",
  "working-aggregate-persistence.scheduling",
  "working-aggregate-persistence.writers",
].map((name) => `src/lib/testing/${name}.integration.test.ts`);
const legacyFenceSuites = [
  "legacy-backfill-fence",
  "legacy-backfill-fence.execution",
  "legacy-backfill-fence.ownership",
].map((name) => `src/lib/testing/${name}.integration.test.ts`);
const privateDraftSuite =
  "src/lib/testing/private-draft-http.integration.test.ts";
const legacyBackfillSuite =
  "src/lib/testing/legacy-backfill.integration.test.ts";
const securitySuites = [
  "src/lib/auth/live-postgres.integration.test.ts",
  "src/lib/auth/live-postgres.settings.integration.test.ts",
];

export async function runFamilySuites(context: SuiteContext) {
  if (process.argv.includes("--media-details-only")) {
    await createMediaDetailsFixture(context.prisma);
  }

  if (process.argv.includes("--media-details-only")) {
    await runMediaDetailsSuite(context);
  } else if (process.argv.includes("--media-reconciliation-only")) {
    npm([
      "--workspace",
      "api",
      "test",
      "--",
      "src/lib/services/media-variant-reconciliation.integration.test.ts",
      "src/lib/services/media-variant-upload-delivery.integration.test.ts",
      "--maxWorkers=1",
      "--testTimeout=30000",
    ]);
  } else if (process.argv.includes("--media-variant-backfill-only")) {
    npm([
      "--workspace",
      "api",
      "test",
      "--",
      "src/lib/services/media-variant-lifecycle.integration.test.ts",
      "src/lib/services/media-variant-reconciliation.integration.test.ts",
      "src/lib/services/media-variant-upload-delivery.integration.test.ts",
      "src/lib/services/media-variant-backfill.integration.test.ts",
      "--maxWorkers=1",
      "--testTimeout=30000",
    ]);
  } else if (context.family === "content") {
    await runContentSuites(context);
  } else {
    npm([
      "--workspace",
      "api",
      "test",
      "--",
      ...securitySuites,
      "--maxWorkers=1",
    ]);
  }
}

async function createMediaDetailsFixture(prisma: PrismaClient) {
  await prisma.media.create({
    data: {
      id: mediaDetailsId,
      url: `/media/${mediaDetailsId}`,
      key: null,
      mime: "image/jpeg",
      filename: "legacy-media-details.jpg",
      title: null,
      originalMime: null,
      size: null,
      width: null,
      height: null,
      folderId: null,
      uploadedById: null,
      alt: null,
      caption: null,
      description: null,
      updatedAt: null,
    },
  });
}

async function runMediaDetailsSuite(context: SuiteContext) {
  const databaseUrl = process.env.DATABASE_URL;

  try {
    process.env.DATABASE_URL = `postgresql://nextpress_dev_api:${context.password}@127.0.0.1:${context.port}/${context.database}`;
    npm([
      "--workspace",
      "api",
      "test",
      "--",
      "src/lib/services/media-details-runtime.integration.test.ts",
      "--maxWorkers=1",
      "--testTimeout=30000",
    ]);
  } finally {
    process.env.DATABASE_URL = databaseUrl;
  }

  await context.prisma.media.delete({ where: { id: mediaDetailsId } });
}

async function runContentSuites(context: SuiteContext) {
  // These suites assert complete user and public-content inventories.
  // Run them before the persistence suites retain rows in this cluster.
  npm([
    "--workspace",
    "api",
    "test",
    "--",
    "src/lib/auth/user-administration.integration.test.ts",
    "src/lib/repos/content-transaction.integration.test.ts",
    "src/app/api/admin/navigation.integration.test.ts",
    "src/lib/services/content-editorial-actions.integration.test.ts",
    "--maxWorkers=1",
    "--testTimeout=30000",
  ]);
  await context.interruption.checkpoint();
  grantPrivateAppRole(context);
  process.env.NEXTPRESS_PRIVATE_TEST_DATABASE_URL = `postgresql://np_private_app:${context.password}@127.0.0.1:${context.port}/${context.database}`;
  await runSelectedContentSuites(context);
}

function grantPrivateAppRole(context: SuiteContext) {
  sql(
    context.container,
    context.database,
    `
          CREATE ROLE np_private_app LOGIN PASSWORD '${context.password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
          GRANT CONNECT ON DATABASE ${context.database} TO np_private_app;
          GRANT USAGE ON SCHEMA public TO np_private_app;
          GRANT EXECUTE ON FUNCTION pg_control_system() TO np_private_app;
          GRANT SELECT ON "User","Role","Account","Session","OAuthProvider","SiteSettings",
            "Page","PageRevision","PageOnTaxonomy","PageMedia","Taxonomy","Media",
            "MediaVariant","MediaVariantLease","ContentRevision","ContentRevisionMedia",
            "NavigationMenu","NavigationItem","NavigationAssignment",
            "ContentEditorialState","LegacyBackfillFence","NPContentFence","NPWorkingRevision",
            "NPWorkingMedia","NPWorkingTaxonomy","NPWorkingPage" TO np_private_app;
          GRANT INSERT, DELETE ON "Session" TO np_private_app;
          GRANT INSERT ON "NPContentFence","NPWorkingRevision","NPWorkingMedia","NPWorkingTaxonomy","NPWorkingPage" TO np_private_app;
          GRANT UPDATE ON "NPContentFence" TO np_private_app;
          GRANT UPDATE (id) ON "LegacyBackfillFence","Media","Taxonomy" TO np_private_app;
          -- Disposable cluster only, verified above and destroyed in finally.
          -- Narrow locked-read function avoids granting auth-table UPDATE.
          GRANT EXECUTE ON FUNCTION public.np_lock_publication_actor(text) TO np_private_app;
          -- Allow only the publication mapper's columns, never identity/ownership,
          -- specialized historical data, counters, Page DELETE or history UPDATE.
          GRANT UPDATE ("title","slug","content","readingMinutes","excerpt","editorialLabel","homepageComposition","layout","listingTaxonomyId","pageDocument",
            "inHeaderMenu","inFooterMenu","status","publishedAt","workingVersion","updatedAt") ON "Page" TO np_private_app;
          GRANT INSERT ON "PageRevision","PageOnTaxonomy" TO np_private_app;
          GRANT DELETE ON "PageOnTaxonomy" TO np_private_app;
          GRANT DELETE ON "Media","MediaVariant","MediaVariantLease" TO np_private_app;

        `,
  );
}

// Focused flags select one suite group; without a flag the full content run
// keeps the persistence suites before the private draft HTTP suite.
async function runSelectedContentSuites(context: SuiteContext) {
  const focusedSuites = {
    "--working-aggregate-only": workingAggregateSuites,
    "--legacy-backfill-fence-only": legacyFenceSuites,
    "--private-draft-http-only": [privateDraftSuite],
    "--private-draft-preview-only": [
      privateDraftSuite,
      "--testNamePattern=authorized thumbnail",
    ],
  };
  const selection = Object.entries(focusedSuites).find(([flag]) =>
    process.argv.includes(flag),
  );

  if (selection) {
    runContentTests(selection[1]);
  } else if (process.argv.includes("--private-draft-http-after-persistence")) {
    // Vitest sorts files independently of the order of its path filters.
    runContentTests([
      ...workingAggregateSuites,
      legacyBackfillSuite,
      ...legacyFenceSuites,
    ]);
    await context.interruption.checkpoint();
    runContentTests([privateDraftSuite]);
  } else {
    runContentTests([
      "src/lib/testing/postgres-feasibility.integration.test.ts",
      ...workingAggregateSuites,
      "src/lib/testing/editorial-persistence.integration.test.ts",
      legacyBackfillSuite,
      ...legacyFenceSuites,
      privateDraftSuite,
      "src/lib/services/media-variant-reconciliation.integration.test.ts",
      "src/lib/services/media-variant-backfill.integration.test.ts",
    ]);
  }
}

function runContentTests(tests: string[]) {
  npm([
    "--workspace",
    "api",
    "test",
    "--",
    ...tests,
    ...(process.argv.includes("--shuffle")
      ? [
          "--sequence.shuffle.files",
          "--sequence.shuffle.tests",
          "--sequence.seed=42",
        ]
      : []),
    "--maxWorkers=1",
    "--testTimeout=30000",
  ]);
}
