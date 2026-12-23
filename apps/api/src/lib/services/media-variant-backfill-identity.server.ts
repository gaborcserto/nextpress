import "server-only";

import type { PrismaClient } from "@nextpress/db/generated/prisma/client";

export async function verifyMediaVariantBackfillPrivileges(db: PrismaClient) {
  if (!isBackfillPrivilegeSetAccepted(await readBackfillPrivileges(db))) {
    const error = new Error("BACKFILL_PRIVILEGES_INVALID");
    Object.assign(error, { code: "BACKFILL_PRIVILEGES_INVALID" });
    throw error;
  }
}

/** Reads the role's effective privileges in one round trip. */
async function readBackfillPrivileges(db: PrismaClient) {
  const [privileges] = await db.$queryRaw<
    {
      canCreateInPublic: boolean;
      canReadMedia: boolean;
      canLockMedia: boolean;
      canReadVariants: boolean;
      canWriteVariants: boolean;
      canReadLeases: boolean;
      canWriteLeases: boolean;
      canReadAttempts: boolean;
      canRegisterAttempts: boolean;
      canAccessMigrations: boolean;
      hasRoleMembership: boolean;
    }[]
  >`
    SELECT
      has_schema_privilege(current_user, 'public', 'CREATE') AS "canCreateInPublic",
      has_table_privilege(current_user, 'public."Media"', 'SELECT') AS "canReadMedia",
      has_column_privilege(current_user, 'public."Media"', 'id', 'UPDATE') AS "canLockMedia",
      has_table_privilege(current_user, 'public."MediaVariant"', 'SELECT') AS "canReadVariants",
      (
         has_table_privilege(current_user, 'public."MediaVariant"', 'INSERT')
        AND has_table_privilege(current_user, 'public."MediaVariant"', 'UPDATE')
        AND has_table_privilege(current_user, 'public."MediaVariant"', 'DELETE')
      ) AS "canWriteVariants",
      has_table_privilege(current_user, 'public."MediaVariantLease"', 'SELECT') AS "canReadLeases",
      (
        has_table_privilege(current_user, 'public."MediaVariantLease"', 'INSERT')
        AND has_table_privilege(current_user, 'public."MediaVariantLease"', 'UPDATE')
        AND has_table_privilege(current_user, 'public."MediaVariantLease"', 'DELETE')
      ) AS "canWriteLeases",
      has_table_privilege(current_user, 'public."MediaVariantAttemptFile"', 'SELECT') AS "canReadAttempts",
      has_table_privilege(current_user, 'public."MediaVariantAttemptFile"', 'INSERT') AS "canRegisterAttempts",
      (
        has_table_privilege(current_user, 'public."_prisma_migrations"', 'SELECT')
        OR has_table_privilege(current_user, 'public."_prisma_migrations"', 'INSERT')
        OR has_table_privilege(current_user, 'public."_prisma_migrations"', 'UPDATE')
        OR has_table_privilege(current_user, 'public."_prisma_migrations"', 'DELETE')
       ) AS "canAccessMigrations",
       EXISTS (
         SELECT 1 FROM pg_auth_members WHERE member = (
           SELECT oid FROM pg_roles WHERE rolname = current_user
         )
       ) AS "hasRoleMembership"`;

  return privileges;
}

/** The backfill role may write only derivative tables, never create objects, inherit roles or reach migrations. */
function isBackfillPrivilegeSetAccepted(
  privileges: Awaited<ReturnType<typeof readBackfillPrivileges>> | undefined,
) {
  return (
    !!privileges &&
    !privileges.canCreateInPublic &&
    !privileges.hasRoleMembership &&
    privileges.canReadMedia &&
    privileges.canLockMedia &&
    privileges.canReadVariants &&
    privileges.canWriteVariants &&
    privileges.canReadLeases &&
    privileges.canWriteLeases &&
    privileges.canReadAttempts &&
    privileges.canRegisterAttempts &&
    !privileges.canAccessMigrations
  );
}
