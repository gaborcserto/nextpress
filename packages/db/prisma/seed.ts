import { config } from "dotenv";
import { resolve } from "node:path";

import { developmentPages, developmentTaxonomies } from "./development-content";
import { loadApiEnvironment } from "../src/api-environment";
import { formatDatabaseTarget, resolveDatabase } from "../src/database-config";
import { ensureDemoContent } from "../src/demo-content";
import { assertDevelopmentSeedAllowed } from "../src/development-seed-policy";

// Optional demo content. Installation creates only the required system records (see apps/api bootstrap).
loadApiEnvironment();
const seedOptions: NodeJS.ProcessEnv = {};
config({
  path: resolve(__dirname, "../.env"),
  processEnv: seedOptions,
  quiet: true,
});
const { connectionString, target } = resolveDatabase(process.env);
assertDevelopmentSeedAllowed({
  ...process.env,
  DATABASE_URL: connectionString,
  ALLOW_DEVELOPMENT_CONTENT_SEED:
    process.env.ALLOW_DEVELOPMENT_CONTENT_SEED ??
    seedOptions.ALLOW_DEVELOPMENT_CONTENT_SEED,
});
console.info(`Demo seed database target: ${formatDatabaseTarget(target)}`);

async function seedDemoContent() {
  const { prisma } = await import("../src/client");

  try {
    await ensureDemoContent(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

seedDemoContent()
  .then(() => {
    console.log(
      `Seed OK: ${developmentPages.length} demo pages/posts and ${developmentTaxonomies.length} tags`,
    );
  })
  .catch(() => {
    console.error("Demo content seeding failed");
    process.exitCode = 1;
  });
