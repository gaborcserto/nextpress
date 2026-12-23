import "server-only";

import type { PrismaClient } from "@nextpress/db/generated/prisma/client";

export class BackfillFenceError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Operator target configuration is independently compared with the live connection, never a fence claim. */
export async function verifyBackfillDatabase(db: PrismaClient) {
  const expected = verifyConfiguredTarget();

  const [identity] = await db.$queryRaw<
    { database: string; cluster: string; role: string; safe: boolean }[]
  >`
    SELECT current_database() AS database, (SELECT system_identifier::text FROM pg_control_system()) AS cluster,
    current_user AS role,
    NOT (
      rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls
      OR pg_is_in_recovery()
      OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)
    ) AS safe
    FROM pg_roles WHERE rolname = current_user`.catch((error: unknown) => {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "42501"
        ? "BACKFILL_CLUSTER_ID_UNAVAILABLE"
        : "BACKFILL_IDENTITY_UNVERIFIABLE";
    throw new BackfillFenceError(code);
  });

  if (
    !identity ||
    identity.database !== expected.database ||
    identity.cluster !== expected.cluster ||
    identity.role !== expected.role ||
    !identity.safe
  ) {
    throw new BackfillFenceError("BACKFILL_IDENTITY_MISMATCH");
  }
}

/** The operator's declared database, cluster and role must be present and agree with the connection URL. */
function verifyConfiguredTarget() {
  const database = process.env.NEXTPRESS_BACKFILL_DATABASE_NAME;
  const cluster = process.env.NEXTPRESS_BACKFILL_CLUSTER_ID;
  const role = process.env.NEXTPRESS_BACKFILL_DATABASE_ROLE;

  if (
    !database ||
    !/^nextpress_[a-z0-9_]+$/.test(database) ||
    !cluster ||
    !/^\d+$/.test(cluster) ||
    !role
  ) {
    throw new BackfillFenceError("BACKFILL_IDENTITY_REQUIRED");
  }

  let connection: URL;

  try {
    connection = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new BackfillFenceError("BACKFILL_IDENTITY_MISMATCH");
  }

  if (
    connection.pathname !== `/${database}` ||
    connection.username !== role ||
    !["postgres:", "postgresql:"].includes(connection.protocol) ||
    connection.search ||
    connection.hash
  ) {
    throw new BackfillFenceError("BACKFILL_IDENTITY_MISMATCH");
  }

  return { database, cluster, role };
}
