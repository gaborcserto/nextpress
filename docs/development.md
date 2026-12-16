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

The API runtime uses `apps/api/.env` and the restricted `nextpress_dev_api` role. Local editorial migrations use the ignored `packages/db/.env.migrator` file and the dedicated `nextpress_dev_migrator` role. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

Before local migration work, verify both targets:

```sh
npm run db:target
npm run db:migration-target
npm run db:migration-ready
npm --workspace @nextpress/db run prisma:deploy
npm run db:migration-ready
```

Production and CI use their injected database URL. Never deploy migrations as the local provisioner. After changing `packages/db/prisma/schema.prisma`, run `npm run prisma:generate`; generation does not apply migrations. Do not run migration or bootstrap commands against data that must be preserved without an approved recovery plan.

If Prisma reports denied access to `_prisma_migrations`, verify the runtime and migration targets; do not grant the runtime role access. For local migrator credential recovery, follow the guarded procedure in [AGENTS.md](../AGENTS.md).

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

For database and browser integration suites, use the commands in the owning workspace README and `npm run test:e2e`. Guarded runners create run-owned resources and clean up only resources whose ownership they verify. Keep their documented ports free; do not clean up by name prefix or prune Docker resources.

## Troubleshooting

- Wrong database: inspect `npm run db:target` and process-level `DATABASE_URL` overrides.
- Missing Prisma client: run `npm run prisma:generate` and restart the API process.
- No public content in a fresh database is expected until content is created and published.
- Keep `MEDIA_STORAGE_ROOT` outside public directories and back it up with PostgreSQL.
- PDF upload failures can indicate missing/unsupported qpdf; see [Deployment](deployment.md#pdf-requirements).
- For API integration details, use the [API workspace README](../apps/api/README.md).
