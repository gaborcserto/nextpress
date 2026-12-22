# Development

## Requirements and setup

Use Node.js 24.x, npm 12.2.2 and Docker Compose for the standard local PostgreSQL setup.

1. Run `npm ci`.
2. Copy the relevant root and application `.env.example` files. Keep secrets in ignored local `.env` files. Set a strong `BETTER_AUTH_SECRET` and the local API `DATABASE_URL` in `apps/api/.env`.
3. For a fresh isolated local database, set a new `POSTGRES_VOLUME_NAME` in root `.env`, create that Docker volume, then run `npm run db:up`. Preserve the existing volume when returning to an installation.
4. Check the selected target with `npm run db:target` before database writes.
5. Run `npm run prisma:generate` and apply the committed migrations with `npm run prisma:deploy`.
6. Create the administrator and required settings with `npm run admin:bootstrap`.
7. Start the applications with `npm run dev`.

Admin is at port 49101, Web at 49100 and API at 49102. Use `npm run dev:admin`, `npm run dev:web` or `npm run dev:api` for focused startup.

## Database workflow

The API runtime uses `apps/api/.env` and the restricted `nextpress_dev_api` role. Local editorial migrations use the ignored `packages/db/.env.migrator` file and the dedicated `nextpress_dev_migrator` role. Start from [`packages/db/.env.migrator.example`](../packages/db/.env.migrator.example), set its migration URL to the intended database, and keep the credential private. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

Before local migration work, verify both targets:

```sh
npm run db:target
npm run db:migration-target
npm run db:migration-ready
npm --workspace @nextpress/db run prisma:deploy
npm run db:migration-ready
```

Production and CI use their injected database URL. Never deploy migrations as the local provisioner. After changing `packages/db/prisma/schema.prisma`, run `npm run prisma:generate`; generation does not apply migrations. Do not run migration or bootstrap commands against data that must be preserved without an approved recovery plan.

The media migrations are incremental and apply through the normal `npm run prisma:deploy` workflow. They add folder metadata, a nullable media association and an optional editorial title; existing media rows remain at root with no title. Verify runtime and migrator targets before applying them to an existing database.

The media privilege migration grants the local `nextpress_dev_api` role only the operations required for folders, variants, attempt records and the `Media.folderId` and `Media.title` columns. It grants no sequence privileges because these records use text identifiers. If the role is not present at migration time, provision equivalent table and column privileges through the deployment's restricted provisioning workflow. The runtime role never owns the schema or accesses `_prisma_migrations`.

If Prisma reports denied access to `_prisma_migrations`, verify the runtime and migration targets; do not grant the runtime role access. For local migrator credential recovery, follow the guarded procedure in [AGENTS.md](../AGENTS.md).

### Existing databases and migration recovery

Keep the existing `.env` files and PostgreSQL volume when returning to an installation. Before database writes, inspect the runtime target with `npm run db:target`; before migrations, inspect both the runtime and migration targets with `npm run db:target` and `npm run db:migration-target`. Do not run setup or migration commands against data that must be preserved until you have a verified recovery plan.

If migration reports an unexpected state or permission error, stop and inspect the target and migration status with `npm run db:migration-ready`. Confirm the intended migrator role and credentials, then follow the guarded recovery procedure in [AGENTS.md](../AGENTS.md). Do not reset the database, edit migration history, deploy as the local provisioner, or grant the runtime role access to `_prisma_migrations` to clear an error.

Existing development databases need the reading-time backfill after pulling migrations that add `Page.readingMinutes`: run `npm --workspace @nextpress/db run backfill:reading-minutes` after `npm run prisma:migrate`. Without it, existing stories show no reading time. The script uses the API runtime configuration in `apps/api/.env`.

### Local Docker volume

The root `.env` selects the Compose database volume through `POSTGRES_VOLUME_NAME`. For a new local database, choose a new name, create it with `docker volume create <volume-name>`, and then start the database with `npm run db:up`. For an existing installation, retain its volume name. Inspect Docker's current context and the exact volume before any manual removal; removing the volume permanently deletes its database data. Do not use prune commands for project cleanup.

### Optional sample content

Copy `packages/db/.env.example` to `packages/db/.env`, set `ALLOW_DEVELOPMENT_CONTENT_SEED=true`, verify the target with `npm run db:target`, and run `npm run db:seed`. The seed command refuses production and targets that are not explicitly permitted. Sample content is optional; a fresh installation can instead create and publish content through Admin.

## Checks

```sh
npm run format:changed -- --files path/to/file.md
npm run format:check:changed -- --files path/to/file.md
npm run lint
npm run structure:changed
npm run typecheck
npm test
npm run build
npm run prisma:validate
npm run openapi:validate
npm run agents:validate
```

Use workspace lint and tests for focused changes, for example `npm --workspace admin run lint` and `npm --workspace admin test`. `npm test` does not provision PostgreSQL. API database integration tests are opt-in and must use guarded disposable runners, never a shared or production database.

For database and browser integration suites, use the commands in the owning workspace README and the E2E commands below. Guarded runners create run-owned resources and clean up only resources whose ownership they verify. Keep the documented ports free; do not clean up by name prefix or prune Docker resources.

### End-to-end tests

Playwright specs live in `e2e/`. Each run provisions a disposable PostgreSQL database (`nextpress_e2e`), applies migrations, verifies the legacy-data upgrade, and seeds one disposable administrator per spec file (`apps/api/scripts/e2e-identities.ts`). Specs share one API, Admin and Web server session per run, so the three servers start once for the shared session instead of once per spec file. Each spec file signs in as its own administrator (`e2e/admin-session.ts`), so per-user mutation budgets, which live in the API process, are not shared across files. `e2e/media-library.spec.ts` still starts a fresh session per test, as before, because all of its tests share one identity and its uploads draw on the 30-per-10-minutes creation budget.

| Command                          | Projects                  | Selection                        | PostgreSQL families |
| -------------------------------- | ------------------------- | -------------------------------- | ------------------- |
| `npm run test:e2e`               | Chromium                  | `@smoke` and `@critical`         | no                  |
| `npm run test:e2e:smoke`         | Chromium                  | `@smoke`                         | no                  |
| `npm run test:e2e:critical`      | Chromium                  | `@critical`                      | no                  |
| `npm run test:e2e:functional`    | Chromium                  | every spec                       | no                  |
| `npm run test:e2e:responsive`    | Chromium                  | responsive and layout spec files | no                  |
| `npm run test:e2e:visual`        | Chromium                  | `@visual` screenshot acceptance  | no                  |
| `npm run test:e2e:cross-browser` | Chromium, Firefox, WebKit | `@cross-browser`                 | no                  |
| `npm run test:e2e:full`          | every configured project  | every spec                       | content, security   |

Group membership is a title prefix (for example `test("@critical ...")`); the group table is in `scripts/e2e.mjs`. Tag a test to add it to a group. The default group does not run the browser, theme, language, viewport or screenshot matrix. The PostgreSQL families run only in `full`, and `--browser-only` skips them there; the CI validate job already runs the same families for every change.

Targeted runs pass spec paths or Playwright flags after `--`. A spec path keeps the group's tag selection, so `npm run test:e2e -- e2e/cms.spec.ts` runs only that file's tagged tests. `--grep=<pattern>` replaces the group's tag selection, and `--project=<name>` replaces its projects. `node scripts/e2e.mjs --group=<name> --plan` prints the selected files, invocation count and server starts without starting Docker. Playwright output for each run is kept under the ignored `.notes/e2e-results/<run>/`.

#### CI and E2E

- `ci.yml` selects browser coverage from the complete changed-file set. Documentation and agent-resource-only changes, and isolated unit-test changes, skip browser E2E. Relevant application changes run Chromium smoke and critical tests. Pull requests with UI, API, auth, database, shared runtime, dependency, runner or uncertain changes run functional coverage; this group contains all Chromium specs, so responsive and visual assertions run once without a separate overlapping invocation. Master pushes use smoke and critical for those changes while preserving all static, structural, unit, integration and security gates. Version-tag pushes run the full configured regression, including cross-browser and PostgreSQL families. This repository has no release publication workflow, so tag-triggered CI verifies a release after tag creation but cannot block an external publication process. `quality-gates` requires E2E only when the selector or release event requires it; an unexpected skip or failure still fails the aggregate gate.
- `e2e-extended.yml` runs the functional Chromium regression daily at 02:00 UTC, except Monday when the weekly full regression runs at 02:17 UTC. Nightly runs compare against the latest successful scheduled functional or full run and skip only when no browser-relevant changes have landed. Failed, cancelled, missing or uncertain prior state runs again. Weekly coverage includes Chromium, Firefox, WebKit and PostgreSQL. Manual dispatch preserves the `full`, `cross-browser`, `responsive`, `visual` and `functional` choices.
- Failure diagnostics (traces, error context and screenshots) are uploaded from `.notes/e2e-results`.

#### Safe continuation

Each run creates its own disposable database and network, and cleans up only what it verified as owned. Rerun the same command after an interruption; a new run never reuses a previous database. If the runner reports `E2E cleanup failed`, it prints the container and network it could not remove. Remove only those, after confirming the `nextpress.disposable` label on each.

## Troubleshooting

- Wrong database: inspect `npm run db:target` and process-level `DATABASE_URL` overrides.
- Migration permission or history errors: verify `npm run db:target` and `npm run db:migration-target`; use the restricted migration role and follow the recovery procedure above.
- Database unavailable: check Docker Compose status and confirm the configured PostgreSQL port is free before starting the service.
- Missing Prisma client: run `npm run prisma:generate` and restart the API process.
- No public content in a fresh database is expected until content is created and published.
- Keep `MEDIA_STORAGE_ROOT` outside public directories and back it up with PostgreSQL.
- If a local database matters, stop before creating or removing volumes or resetting data; confirm the selected volume and arrange a backup or restore plan first.
- PDF upload failures can indicate missing/unsupported qpdf; see [Deployment](deployment.md#pdf-requirements).
- For API integration details, use the [API workspace README](../apps/api/README.md).
