import { Client } from "pg";

import { recoveryTargets } from "./private-draft-recovery-targets";
import {
  privateDraftRuntimeRole,
  privateDraftRuntimeRoleSql,
} from "../apps/api/src/lib/testing/private-draft-runtime-role";

// Prepares the guarded rehearsal runtime for the private draft recovery cases: the restricted
// runtime role with its intended grants, and the fixed Post and Page targets created as the owner.
const disposableDatabaseUrl =
  /^postgresql:\/\/postgres:[^@]+@localhost:55441\/nextpress_e2e$/;

async function preparePrivateDraftRuntime() {
  const ownerUrl = process.env.DATABASE_URL ?? "";
  const password = process.env.NEXTPRESS_E2E_PRIVATE_DRAFT_PASSWORD ?? "";

  assertDisposableDatabase(ownerUrl);

  if (!password) {
    throw new Error("NEXTPRESS_E2E_PRIVATE_DRAFT_PASSWORD is required");
  }

  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();

  try {
    await owner.query(privateDraftRuntimeRoleSql("nextpress_e2e", password));
  } finally {
    await owner.end();
  }

  const { prisma } = await import("@nextpress/db/src/client");

  try {
    for (const target of recoveryTargets) {
      await prisma.page.upsert({
        where: { id: target.id },
        update: {},
        create: {
          id: target.id,
          type: target.type,
          slug: target.slug,
          title: target.title,
          content: "",
        },
      });
    }

    console.log(
      `Prepared the ${privateDraftRuntimeRole} runtime role and ${recoveryTargets.length} recovery targets`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

function assertDisposableDatabase(url: string) {
  if (!disposableDatabaseUrl.test(url)) {
    throw new Error(
      "Private draft runtime fixtures must run against the disposable E2E database",
    );
  }
}

preparePrivateDraftRuntime().catch((error: unknown) => {
  console.error("E2E private draft runtime fixtures failed", error);
  process.exitCode = 1;
});
