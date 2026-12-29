import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const migrationsDirectory = new URL("../prisma/migrations/", import.meta.url);
const initialSchemaFile = new URL(
  "../prisma/migrations/20261229120000_initial_schema/migration.sql",
  import.meta.url,
);
const runtimePermissionsFile = new URL(
  "../prisma/migrations/20261229120100_runtime_permissions/migration.sql",
  import.meta.url,
);

async function readSchema() {
  return readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
}

describe("Prisma schema", () => {
  it("consolidates pre-release history into an initial schema and a runtime permissions migration", async () => {
    const entries = await readdir(migrationsDirectory);

    const migrations = entries.filter(
      (entry) => entry !== "migration_lock.toml",
    );

    expect(migrations).toEqual([
      "20261229120000_initial_schema",
      "20261229120100_runtime_permissions",
    ]);
  });

  it("keeps the initial schema free of shadow editorial and backfill infrastructure", async () => {
    const migration = await readFile(initialSchemaFile, "utf8");

    expect(migration).not.toMatch(
      /ContentEditorialState|ContentRevision|ContentDraft|ContentPublication|EditorialOperation|ContentEditLease|LegacyBackfillFence|guard_legacy_backfill_mutation|legacy_backfill_guard|private_maintenance_guard/,
    );
  });

  it("keeps the initial schema free of role grants so the schema migration does not depend on runtime roles", async () => {
    const migration = await readFile(initialSchemaFile, "utf8");

    expect(migration).not.toMatch(/^\s*(GRANT|REVOKE)\b/m);
  });

  it("guards the development runtime grants behind the role check", async () => {
    const migration = await readFile(runtimePermissionsFile, "utf8");

    expect(migration).toContain(
      "IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN",
    );
    expect(migration).toContain(
      'GRANT UPDATE ("title", "alt", "caption", "description", "updatedAt") ON TABLE "Media" TO nextpress_dev_api;',
    );
    expect(migration).toContain(
      'GRANT UPDATE ("name", "firstName", "lastName", "website", "biography", "avatarMediaId") ON TABLE "User" TO nextpress_dev_api;',
    );
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.np_lock_publication_actor(text) FROM PUBLIC;",
    );
  });

  it("keeps derivative identity unique and requires explicit parent cleanup", async () => {
    const schema = await readSchema();
    const migration = await readFile(initialSchemaFile, "utf8");

    expect(schema).toMatch(/@@id\(\[mediaId, variant, version\]\)/);
    expect(schema).toMatch(
      /media Media @relation\(fields: \[mediaId\], references: \[id\], onDelete: Restrict\)/,
    );
    expect(migration).toContain('PRIMARY KEY ("mediaId","variant","version")');
    expect(migration).toContain(
      'FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE RESTRICT',
    );
    expect(migration).toContain('CREATE UNIQUE INDEX "MediaVariant_key_key"');
  });

  it("uses PostgreSQL without connecting to a database", async () => {
    const schema = await readSchema();

    expect(schema).toMatch(/provider\s*=\s*"postgresql"/);
  });

  it("creates menu items visible by default", async () => {
    const schema = await readSchema();
    const migration = await readFile(initialSchemaFile, "utf8");

    expect(schema).toMatch(/visible\s+Boolean\s+@default\(true\)/);
    expect(migration).toMatch(/"visible" BOOLEAN NOT NULL DEFAULT true/);
  });

  it("enforces a singleton Homepage with a partial unique index", async () => {
    const migration = await readFile(initialSchemaFile, "utf8");

    expect(migration).toMatch(
      /CREATE UNIQUE INDEX "Page_homepage_singleton_key" ON "Page" \("type", "layout"\)\s+WHERE "type" = 'PAGE' AND "layout" = 'HOME';/,
    );
  });

  it("keeps Better Auth's refresh token expiry field mapped", async () => {
    const schema = await readSchema();

    const auth = await readFile(
      new URL("../../../apps/api/src/lib/auth/auth-server.ts", import.meta.url),
      "utf8",
    );

    const migration = await readFile(initialSchemaFile, "utf8");

    expect(schema).toMatch(/refresh_token_expires_at\s+DateTime\?/);
    expect(auth).toMatch(/refreshTokenExpiresAt:\s*"refresh_token_expires_at"/);
    expect(migration).toMatch(/"refresh_token_expires_at" TIMESTAMP\(3\)/);
  });
});
