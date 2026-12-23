import { prisma } from "@nextpress/db/src/client";
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { z } from "zod";

// Standalone Node needs the server marker alias supplied by Next server builds.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      specifier === "server-only"
        ? "next/dist/compiled/server-only/empty.js"
        : specifier,
      context,
    );
  },
});

const ownershipSchema = z.object({
  owner: z.uuid(),
  generation: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(BigInt),
});
const commandSchema = z.enum([
  "dry-run",
  "acquire",
  "execute",
  "renew",
  "release",
  "seal",
  "unseal",
]);

async function loadServices() {
  const execution =
    await import("../src/lib/services/legacy-backfill/legacy-backfill-execution.server");
  const fence =
    await import("../src/lib/services/legacy-backfill/legacy-backfill-fence.server");
  const writerOwnership =
    await import("../src/lib/services/legacy-writer-ownership.server");

  return { execution, fence, writerOwnership };
}

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("DEVELOPMENT_MODE_REQUIRED");
  }

  const services = await loadServices();
  const command = commandSchema.parse(process.argv[2]);
  const cohortPath = z.string().min(1).parse(process.argv[3]);
  const cohort = services.execution.LegacyExecutionSchema.parse(
    JSON.parse(readFileSync(cohortPath, "utf8")),
  );

  if (command === "dry-run") {
    console.log(
      JSON.stringify(
        await services.execution.inspectLegacyExecution(prisma, cohort),
      ),
    );

    return;
  }

  const tokenPath = z.string().min(1).parse(process.argv[4]);
  await services.execution.preflightLegacyExecution(prisma);

  if (command === "acquire") {
    await acquireOwnershipToken(services, tokenPath);

    return;
  }

  const ownership = ownershipSchema.parse(
    JSON.parse(readFileSync(tokenPath, "utf8")),
  );
  await applyOwnershipCommand(services, command, ownership, cohort);
}

async function acquireOwnershipToken(services: Services, tokenPath: string) {
  const ownership = await services.fence.acquireBackfillOwnership(prisma);
  // Exclusive creation prevents overwriting a still-useful recovery token.
  writeFileSync(
    tokenPath,
    JSON.stringify({
      ...ownership,
      generation: ownership.generation.toString(),
    }),
    { flag: "wx", mode: 0o600 },
  );
  console.log("BACKFILL_OWNERSHIP_ACQUIRED");
}

async function applyOwnershipCommand(
  services: Services,
  command: z.infer<typeof commandSchema>,
  ownership: Ownership,
  cohort: Cohort,
) {
  if (command === "execute") {
    console.log(
      JSON.stringify(
        await services.execution.executeLegacyBatches(
          prisma,
          ownership,
          cohort,
        ),
      ),
    );
  } else if (command === "renew") {
    await services.fence.renewBackfillOwnership(prisma, ownership);
  } else if (command === "release") {
    await services.fence.releaseBackfillOwnership(prisma, ownership);
  } else {
    for (const pageId of [...new Set(cohort.pageIds)].sort()) {
      await services.fence.renewBackfillOwnership(prisma, ownership);
      await services.writerOwnership.transitionLegacyOwnership(
        prisma,
        ownership,
        pageId,
        command === "seal" ? "READY" : "SHADOW",
      );
    }
  }
}

type Services = Awaited<ReturnType<typeof loadServices>>;
type Cohort = z.infer<Services["execution"]["LegacyExecutionSchema"]>;
type Ownership = z.infer<typeof ownershipSchema>;

main()
  .catch(() => {
    // Raw Prisma errors and operator input can contain content or credentials.
    console.error(
      "BACKFILL_COMMAND_FAILED: inspect read-only diagnostics before recovery; no automatic fence release",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
