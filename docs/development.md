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
npm run typecheck
npm test
npm run build
npm run prisma:validate
npm run openapi:validate
npm run agents:validate
```

Use workspace lint and tests for focused changes, for example `npm --workspace admin run lint` and `npm --workspace admin test`. `npm test` does not provision PostgreSQL. API database integration tests are opt-in and must use guarded disposable runners, never a shared or production database.

For database and browser integration suites, use the commands in the owning workspace README and `npm run test:e2e`. Guarded runners create run-owned resources and clean up only resources whose ownership they verify. `npm run test:e2e` runs each spec file in its own Playwright process, so the per-user mutation budgets (for example 30 content creations per 10 minutes) reset between files; `e2e/media-library.spec.ts` runs one process per test. Pass spec paths to run a subset, for example `npm run test:e2e -- e2e/public-layout.spec.ts`. Playwright output for each file is kept under the ignored `.notes/e2e-results/`. Keep their documented ports free; do not clean up by name prefix or prune Docker resources.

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
