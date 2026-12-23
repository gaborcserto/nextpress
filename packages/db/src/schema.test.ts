import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const migrationsDirectory = new URL("../prisma/migrations/", import.meta.url);
const migrationFile = new URL(
  "../prisma/migrations/20261223120000_v1_initial/migration.sql",
  import.meta.url,
);

async function readSchema() {
  return readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
}

describe("Prisma schema", () => {
  it("consolidates pre-release history into one V1 initial migration", async () => {
    const entries = await readdir(migrationsDirectory);

    const migrations = entries.filter(
      (entry) => entry !== "migration_lock.toml",
    );

    expect(migrations).toEqual(["20261223120000_v1_initial"]);
  });

  it("keeps the V1 migration free of shadow editorial and backfill infrastructure", async () => {
    const migration = await readFile(migrationFile, "utf8");

    expect(migration).not.toMatch(
      /ContentEditorialState|ContentRevision|ContentDraft|ContentPublication|EditorialOperation|ContentEditLease|LegacyBackfillFence|guard_legacy_backfill_mutation|legacy_backfill_guard|private_maintenance_guard/,
    );
  });

  it("keeps derivative identity unique and requires explicit parent cleanup", async () => {
    const schema = await readSchema();
    const migration = await readFile(migrationFile, "utf8");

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
    const migration = await readFile(migrationFile, "utf8");

    expect(schema).toMatch(/visible\s+Boolean\s+@default\(true\)/);
    expect(migration).toMatch(/"visible" BOOLEAN NOT NULL DEFAULT true/);
  });

  it("enforces a singleton Homepage with a partial unique index", async () => {
    const migration = await readFile(migrationFile, "utf8");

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

    const migration = await readFile(migrationFile, "utf8");

    expect(schema).toMatch(/refresh_token_expires_at\s+DateTime\?/);
    expect(auth).toMatch(/refreshTokenExpiresAt:\s*"refresh_token_expires_at"/);
    expect(migration).toMatch(/"refresh_token_expires_at" TIMESTAMP\(3\)/);
  });
});
