# API

The `api` workspace owns Better Auth, server-side authorization, API routes, validation, content services and database access. The admin forwards browser requests here; the public website consumes anonymous `/api/public/*` projections.

Follow the repository [Quick Start](../../README.md#quick-start) for installation, environment setup, migrations and administrator bootstrap. `npm run dev:api` from the root listens on `http://localhost:49102`.

## Configuration

Set the shared development `DATABASE_URL` in the root `.env`. Prisma CLI and both bootstrap and seed commands use the API's environment lookup. Run `npm run db:target` from the root to inspect the selected database without credentials. [environment template](../../.env.example)

The API uses the restricted `nextpress_dev_api` database role at runtime. Prisma migrations must use the separately provisioned `nextpress_dev_migrator` role, which owns the application schema and Prisma migration history. Do not grant schema ownership or migration-table access to the runtime role. For local work, provide the migrator URL only as a temporary process-level `DATABASE_URL` override; never store it in an API environment file or expose it to browser configuration. Before applying migrations, run `npm run db:target` and `npm run db:migration-ready` with that same override. The readiness command is read-only and reports the effective target plus pending migrations. Apply reviewed migrations with `npm --workspace @nextpress/db run prisma:deploy`, then rerun readiness. Local provisioner access is for role setup only; it is not the application's migration credential.

The runtime role needs explicit privileges on each application table. Media runtime privileges are applied by the `runtime_permissions` migration for the local `nextpress_dev_api` role; every other table and the navigation tables are granted by the local provisioning block in `docs/development.md`. The media grant is limited to folder operations, variant lifecycle operations, attempt record reads/inserts and updates to `Media.folderId`, `Media.title`, `Media.alt`, `Media.caption`, `Media.description` and `Media.updatedAt`. Other deployments must apply equivalent least-privilege grants through their restricted provisioning workflow. The runtime role must not own the schema or access `_prisma_migrations`.

`BETTER_AUTH_URL` is the browser-facing Admin origin and `BETTER_AUTH_SECRET` must be unique and at least 32 characters. Existing `NEXT_PUBLIC_BETTER_AUTH_URL` and `NEXT_PUBLIC_ADMIN_URL` entries are compatibility aliases that also contribute trusted origins. Fresh installations can set just `BETTER_AUTH_URL`. OAuth providers require enabling in site settings and complete credentials, from settings or environment variables.

Media files use a private local directory: `MEDIA_STORAGE_ROOT`, or `.media` relative to the API working directory. Back it up alongside PostgreSQL; do not put it under `public/`.

Provision the runtime role separately from the migrator: it needs `SELECT` on `Media`, `MediaVariant`, `MediaVariantLease` and `MediaVariantAttemptFile`; `UPDATE (id)` on `Media` for locked reads; `INSERT`, `UPDATE` and `DELETE` on `MediaVariant` and `MediaVariantLease`; and `INSERT` on `MediaVariantAttemptFile`. It also needs database `CONNECT` and schema `USAGE`. The role must not own the schema or migrations. Verify the deployment's other application permissions separately. Invalid sources are not retried within the invocation, but a later complete pass will encounter them again. Cursors encode media IDs and should be handled as operational data, not secrets or anonymous identifiers.

Private draft admission is off by default and development/test only. The environment switch alone is insufficient: a restricted non-owner role, installed writer fences and the database-privilege checks are also required. Rehearsal supports save, restoration, publish/unpublish and pinned scheduling. No unattended scheduler is installed. Execution callers must carry `nextCursor` as `after` until a sweep completes, then restart to retry refusals; use a caller timeout of at least 65 seconds. The development OpenAPI reference describes the active execution contract. Do not enable rehearsal against the normal development or a shared database by copying test credentials.

## API reference

In development, `/api/openapi` serves the OpenAPI document. The admin exposes the interactive reference at `http://localhost:49101/api-docs` and forwards its JSON route. These documentation routes return 404 outside development; this does not replace endpoint authentication or authorization. Interactive requests use the current session and can modify data.

Run `npm run openapi:validate` from the repository root to validate the document and route coverage.

## Workspace checks

From the repository root:

```sh
npm --workspace api run lint
npm --workspace api run typecheck
npm --workspace api test
npm --workspace api run build
```

Generate Prisma before a direct workspace build using `npm run prisma:generate`. Root development and verification commands are listed in the [repository README](../../README.md).

## Isolated integration tests

Normal `npm test` does not provision PostgreSQL; database suites are opt-in. Backend integration runners provision their own disposable PostgreSQL 18 cluster, verify its identity and remove it after the run. They are separate from `docker-compose.yml` and must never target a development, shared or production database.

Prerequisites: installed dependencies, generated Prisma client, Docker with a local Linux engine and Playwright Chromium. The guarded runner supports Linux's `default` Docker context at `/var/run/docker.sock` and Windows Docker Desktop's `desktop-linux` context. Other platforms or remote Docker endpoints are refused. Install only Chromium, from the root:

```sh
npx playwright install chromium
```

On Linux, use `npx playwright install --with-deps chromium` if browser system libraries are missing; CI uses that form before its browser-dependent backend suite.

Run these **from `apps/api`**, serially:

```sh
npx tsx scripts/b04-postgres.ts content
npx tsx scripts/b04-postgres.ts content --working-aggregate-only
npx tsx scripts/b04-postgres.ts content --private-draft-http-only
npx tsx scripts/b04-postgres.ts content --private-draft-http-after-persistence
npx tsx scripts/b04-postgres.ts security
```

The content family includes database transactions, writer fencing, private-draft HTTP tests with real Better Auth sessions and Chromium editor flows. HTTP/browser processes use a non-owner application role. The security family exercises the isolated authentication lifecycle. The runner sets its own database/test environment and uses an identity manifest; do not hand-configure the opt-in database URLs to bypass it.

Add `--shuffle` to the content integration run to shuffle files and cases with seed 42. The after-persistence mode runs the private-draft rehearsal in a separate Vitest invocation after the persistence suites finish, using the same guarded cluster.

Keep ports `55432` (content database), `55433` (security database), `49312` (test API), `49311` (test Admin) and `49310` (test Web) free. Run the content family without simultaneous dev/build processes for the same apps. If interrupted, preserve its `.b04-disposable.json` evidence and inspect exact resource identity before recovery; do not prune unrelated Docker resources or delete the manifest to bypass admission.

The separate root `npm run test:e2e` command runs the broader Playwright suite with its own disposable database on port `55441`; it does not replace these backend families. Its server ports are defined in [playwright.config.ts](../../playwright.config.ts). Do not run the runners concurrently. A skipped opt-in suite is not a passing database or browser test.
