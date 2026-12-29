# Development

## Requirements and setup

Use Node.js 24.x, npm 12.2.2 and Docker Compose for the standard local PostgreSQL setup.

1. Run `npm ci`.
2. Copy the root `.env.example` to `.env` and fill in its values, as described in [Environment files](#environment-files). Set a strong `BETTER_AUTH_SECRET`, `ADMIN_EMAIL`, an `ADMIN_PASSWORD` of at least 15 characters and the local `DATABASE_URL`.
3. For a fresh isolated local database, set a new `POSTGRES_VOLUME_NAME` in root `.env`, create that Docker volume, then run `npm run db:up`. Preserve the existing volume when returning to an installation.
4. Check the selected target with `npm run db:target` before database writes.
5. Run `npm run prisma:generate` and apply the committed migrations with `npm run prisma:deploy`. The history is two migrations: `initial_schema` (the complete application schema) and `runtime_permissions` (the restricted runtime grants). A database created from earlier development migrations must be reconciled or recreated (see [Existing databases and migration recovery](#existing-databases-and-migration-recovery)).
6. Create the administrator, the required site settings, default roles and the Homepage with `npm run admin:bootstrap`. Repeating it is safe; an existing password is never replaced.
7. Start the applications with `npm run dev`.

Admin is at port 49101, Web at 49100 and API at 49102. Use `npm run dev:admin`, `npm run dev:web` or `npm run dev:api` for focused startup.

## Environment files

Local configuration lives in one ignored file, the root `.env`, created from the root `.env.example`. Values in the file are used only when the process has no value of its own, so shell variables, CI variables and test stubs always win.

| File                        | Read by                             | Contents                                                         |
| --------------------------- | ----------------------------------- | ---------------------------------------------------------------- |
| `.env` (root)               | API, Prisma CLI, seed and bootstrap | Every local variable. Admin and Web receive only their own keys. |
| `packages/db/.env.migrator` | Migration commands only             | `MIGRATION_DATABASE_URL`, the privileged migration credential.   |

The separate migration file keeps the migration role out of every runtime process. It is loaded only when the migration target is selected, so the API, Admin and Web never receive it. Create it from the example line in the root `.env.example`, keep it private, and never commit it.

Variables by responsibility:

- **Database:** `DATABASE_URL` (runtime, read by the API and Prisma CLI), `ALLOW_DEVELOPMENT_CONTENT_SEED` (optional demo seed).
- **Origins:** `BETTER_AUTH_URL` (browser-facing Admin origin), `SITE_URL` (Web canonical origin), `PREVIEW_ADMIN_ORIGIN` (exact Admin origin allowed to frame Web Live Preview, read per request by Web), `NEXT_PUBLIC_PREVIEW_ORIGIN` (Web origin embedded by Admin, set at build time), `API_INTERNAL_ORIGIN` (server-only API origin for Admin and Web). `NEXT_PUBLIC_BETTER_AUTH_URL` and `NEXT_PUBLIC_ADMIN_URL` are compatibility aliases that also add trusted origins; fresh installations can leave them empty.
- **Secrets:** `BETTER_AUTH_SECRET` (at least 32 characters, unique per installation), `NEXTPRESS_REQUEST_CORRELATION_SECRET` (optional; identical in API, Admin and Web).
- **Administrator bootstrap:** `ADMIN_EMAIL` and `ADMIN_PASSWORD` (a new password must have at least 15 characters; an existing password is never replaced), `NEXT_PUBLIC_SITE_URL` (optional initial site URL), `ALLOW_PRODUCTION_ADMIN_SEED` (keep empty locally).
- **Storage and uploads:** `MEDIA_STORAGE_ROOT` (private directory outside `public/`), `DOCUMENT_UPLOAD_MAX_BYTES` (optional cap).
- **OAuth:** the `*_CLIENT_ID` and `*_CLIENT_SECRET` pairs. The API reads them, and a provider is enabled in Admin settings.
- **Docker Compose:** `POSTGRES_VOLUME_NAME`, read by `docker-compose.yml` from the root file.

Admin receives only `API_INTERNAL_ORIGIN`, `NEXT_PUBLIC_PREVIEW_ORIGIN` and `NEXTPRESS_REQUEST_CORRELATION_SECRET`. Web receives `SITE_URL`, `API_INTERNAL_ORIGIN`, `PREVIEW_ADMIN_ORIGIN` and `NEXTPRESS_REQUEST_CORRELATION_SECRET`. Database and authentication secrets therefore never enter their processes. Changing the root `.env` invalidates Turborepo task caches through `globalDependencies`.

Production deployments do not use the root file. Each deployment (API, Admin and Web) sets its own variables in its platform, and `scripts/package-app.mjs` excludes `.env*` files from every standalone artifact. Next.js loads a local `.env` only when one is present, so a deployed process uses platform variables alone.

## Database workflow

The API runtime reads `DATABASE_URL` from the root `.env` and uses the restricted `nextpress_dev_api` role. Local migrations use the ignored `packages/db/.env.migrator` file and the dedicated `nextpress_dev_migrator` role. Keep that credential private. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

### Runtime and installation permissions

The `initial_schema` migration seeds the default navigation (the header holds only the Homepage, the footer starts empty). The `runtime_permissions` migration grants the development runtime role only the media and user-profile privileges listed below. Administrator bootstrap creates the roles, site settings, OAuth provider records, the administrator and the Homepage; it runs as the migration identity, because the runtime role must not gain write access to installation-only records. Sign-in and the core Admin screens need the runtime role to hold read and write privileges on the core tables (users, accounts, sessions, pages, roles and site settings). The migrations do not grant those, so they must be provisioned through the deployment's restricted provisioning workflow, not by widening the runtime role for installation.

Before local migration work, verify both targets:

```sh
npm run db:target
npm run db:migration-target
npm run db:migration-ready
npm --workspace @nextpress/db run prisma:deploy
npm run db:migration-ready
```

To run administrator bootstrap as the installation identity, pass the migration URL as an explicit process `DATABASE_URL` for that single command, after verifying the target with `npm run db:migration-target`. A process override takes precedence over `.env`, so the value never needs to be written to the runtime file. Production and CI use their injected database URL. Never deploy migrations as the local provisioner. After changing `packages/db/prisma/schema.prisma`, run `npm run prisma:generate`; generation does not apply migrations. Do not run migration or bootstrap commands against data that must be preserved without an approved recovery plan.

Folder metadata, the nullable `Media.folderId` association and the optional `Media.title` are part of the `initial_schema` migration. The `runtime_permissions` migration grants the local `nextpress_dev_api` role only the operations required for folders, variants, attempt records and the `Media.folderId`, `Media.title`, `Media.alt`, `Media.caption`, `Media.description` and `Media.updatedAt` columns, because Prisma sets `updatedAt` on every update. It also grants the profile columns of `User`. The migration skips these grants when the role is absent. It grants no sequence privileges because these records use text identifiers. If the role is not present at migration time, provision equivalent table and column privileges through the deployment's restricted provisioning workflow. The runtime role never owns the schema or accesses `_prisma_migrations`.

### Local runtime role provisioning

The `runtime_permissions` migration grants `nextpress_dev_api` only the media and profile privileges above. Every other table the API uses must be granted explicitly, and the migrator role applies these grants once to the local development database. Re-running the block is safe, because `GRANT` is idempotent. The block covers the application tables that the migrations do not grant (the four media tables are granted by `runtime_permissions`, so the database has 25 application tables in total), the publication lock function and the private-draft tables required by the admission gate. It grants no schema ownership, no `CREATE` on the schema, no sequence privileges (every identifier is text or UUID), and no access to `_prisma_migrations`. The `Page` update grant is column-restricted: `authorId`, `createdAt`, the view and like counters and the event and redirect fields are not writable by the runtime role.

```sql
-- Identity, sessions and settings
GRANT SELECT, INSERT, UPDATE, DELETE ON "User", "Account", "Session", "Verification" TO nextpress_dev_api;
GRANT SELECT, INSERT, UPDATE ON "OAuthProvider", "SiteSettings" TO nextpress_dev_api;
GRANT SELECT ON "Role" TO nextpress_dev_api;

-- Pages: creation and deletion, with column-restricted updates
GRANT SELECT, INSERT, DELETE ON "Page" TO nextpress_dev_api;
GRANT UPDATE ("type", "title", "slug", "excerpt", "content", "readingMinutes", "editorialLabel", "homepageComposition", "pageDocument", "layout", "status", "coverId", "listingTaxonomyId", "inHeaderMenu", "inFooterMenu", "publishedAt", "workingVersion", "updatedAt", "parentId", "siblingOrder") ON "Page" TO nextpress_dev_api;
GRANT SELECT, INSERT ON "PageRevision" TO nextpress_dev_api;
GRANT SELECT, INSERT, DELETE ON "PageOnTaxonomy", "PageMedia" TO nextpress_dev_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Taxonomy" TO nextpress_dev_api;

-- Navigation
GRANT SELECT, INSERT, UPDATE, DELETE ON "NavigationMenu", "NavigationItem" TO nextpress_dev_api;
GRANT SELECT, INSERT, DELETE ON "NavigationAssignment" TO nextpress_dev_api;

-- Media: the runtime_permissions migration keeps its media grants; these add the reads, uploads and deletions.
-- Metadata edits (title, alt, caption, description and updatedAt) come from the runtime_permissions migration.
GRANT SELECT, INSERT, DELETE ON "Media" TO nextpress_dev_api;

-- Private working drafts (the admission gate requires these privileges)
GRANT SELECT, INSERT ON "NPWorkingRevision", "NPWorkingMedia", "NPWorkingTaxonomy", "NPWorkingPage" TO nextpress_dev_api;
GRANT SELECT, INSERT, UPDATE ON "NPContentFence" TO nextpress_dev_api;

-- Publication lock used by lifecycle commands
GRANT EXECUTE ON FUNCTION public.np_lock_publication_actor(text) TO nextpress_dev_api;
```

The administrator password in `.env` must satisfy the password policy (15 characters or more) before `bootstrap:admin` can create the administrator; the bootstrap refuses shorter values and does not replace an existing password. Verify after applying: for each table above, `has_table_privilege('nextpress_dev_api', 'public."<table>"', '<privilege>')` must match the block; `has_column_privilege` must be true for the listed `Page` and `Media` update columns and false for `Page.authorId`; `has_table_privilege` on `_prisma_migrations` must be false for every privilege; `has_schema_privilege('nextpress_dev_api', 'public', 'CREATE')` must be false.

If Prisma reports denied access to `_prisma_migrations`, verify the runtime and migration targets; do not grant the runtime role access. For local migrator credential recovery, follow the guarded procedure in [AGENTS.md](../AGENTS.md).

### Existing databases and migration recovery

Databases created from earlier pre-release migration histories have `_prisma_migrations` records for migrations that no longer exist, so `prisma migrate deploy` cannot apply the baseline to them. NextPress is pre-release and keeps no compatibility path for those histories. Such a database has two supported outcomes: recreate it (a new volume or a dropped database, then the steps above), or reconcile it when its schema has been verified to match the baseline, as described in [Development database reconciliation](#development-database-reconciliation). Do not drop or reset a database that holds data you need without a verified backup.

Keep the existing root `.env`, `packages/db/.env.migrator` and PostgreSQL volume when returning to an installation. Before database writes, inspect the runtime target with `npm run db:target`; before migrations, inspect both the runtime and migration targets with `npm run db:target` and `npm run db:migration-target`. Do not run setup or migration commands against data that must be preserved until you have a verified recovery plan.

If migration reports an unexpected state or permission error, stop and inspect the target and migration status with `npm run db:migration-ready`. Confirm the intended migrator role and credentials, then follow the guarded recovery procedure in [AGENTS.md](../AGENTS.md). Do not reset the database, edit migration history, deploy as the local provisioner, or grant the runtime role access to `_prisma_migrations` to clear an error.

### Migration policy

- The `initial_schema` and `runtime_permissions` migrations are the baseline for the first release. Consolidating the pre-release history was a one-time cleanup and is not repeated after release.
- Released migrations are immutable. Never edit, rename or delete a migration that has been applied to a shared or released database; correct the schema with a new migration.
- Future schema changes are incremental migrations, created with `npm run prisma:migrate` against a development database and committed with the code that uses them.
- Every upgrade must preserve existing application data. A destructive change needs an approved plan and a verified backup first.
- The local development runtime grants are split between `runtime_permissions` and the local provisioning block above. That block is applied by the migrator outside the migration history.

### Development database reconciliation

This procedure applies to the local `nextpress_dev_editorial` database. Its history records `20261223120000_v1_initial`, `20261225100000_site_discovery_settings`, `20261226100000_user_profile_fields`, `20261227100000_media_metadata_grants` and `20261228100000_revision_taxonomies`, none of which is in the repository now. Its schema and runtime grants already match the baseline, so the procedure only records the two baseline migrations as applied. It runs no migration SQL, changes no data and does not change roles. It was verified on a restored copy of the database before being proposed for the persistent database.

Run the steps in order from the repository root, using the migrator target only. Stop at the first failure.

1. Confirm the targets with `npm run db:target` and `npm run db:migration-target`. Both must name `127.0.0.1:55434/nextpress_dev_editorial`, and the migration target must use the `nextpress_dev_migrator` role.
2. Confirm the divergence with `npm run db:migration-ready`. It reports the two baseline migrations as not applied and the five retired records as missing from the repository.
3. Take a plain SQL backup, with owners and privileges, outside tracked files: `pg_dump --format=plain --serializable-deferrable` for `nextpress_dev_editorial`, written under the ignored `.notes/db-backups/` folder. Confirm that the file is not empty and that it restores into a disposable database with the expected row counts.
4. Verify that the schema and runtime grants match the baseline before recording anything. The Prisma comparison of the database with `prisma/schema.prisma` (`npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`) must be empty. The PostgreSQL catalogue (tables, columns, constraints, indexes, enums, functions and triggers) must match a database created by `npm run prisma:deploy` on an empty database. Every privilege that `runtime_permissions` grants must be present. Any difference stops the procedure.
5. From `packages/db`, record each baseline migration as applied: `npx prisma migrate resolve --applied 20261229120000_initial_schema`, then `npx prisma migrate resolve --applied 20261229120100_runtime_permissions`.
6. Verify with `npm run db:migration-ready`, which must report that the schema is up to date. Then `npm --workspace @nextpress/db run prisma:deploy` must report no pending migrations, the drift comparison from step 4 must still be empty, and the row counts must match the backup. Start the API with `npm run dev:api` as a smoke test.

The five retired records stay in `_prisma_migrations` as the record of what was applied. They are not deleted or edited by hand. If a step fails, stop, keep the backup, and restore it into a new database rather than resetting the existing one.

### Local Docker volume

The root `.env` selects the Compose database volume through `POSTGRES_VOLUME_NAME`. For a new local database, choose a new name, create it with `docker volume create <volume-name>`, and then start the database with `npm run db:up`. For an existing installation, retain its volume name. Inspect Docker's current context and the exact volume before any manual removal; removing the volume permanently deletes its database data. Do not use prune commands for project cleanup.

### Optional sample content

In the root `.env`, set `ALLOW_DEVELOPMENT_CONTENT_SEED=true`, verify the target with `npm run db:target`, and run `npm run db:seed:demo`. The seed refuses targets that are not permitted for development, so remove the flag when you are finished. The seed command refuses production and targets that are not explicitly permitted. Sample content is optional; a fresh installation can instead create and publish content through Admin.

The demo adds sample tags, standard pages and Posts, and switches on the Homepage carousel and featured stories. Reruns are safe: existing records are not overwritten, a demo page's menu item is added only when that page is created in the run (an item removed in Admin stays removed), and the demo Homepage composition is written only while the Homepage has no composition of its own.

### Product showcase

The showcase is the content of NextPress's own demo website: eight pages (one of them a gallery), fourteen articles and the demo post that are public, two scheduled articles and three drafts. Seventeen articles carry the published status: fifteen are visible now and two become visible on their dates. It is separate from the development demo above. Its sources are in `scripts/showcase/`, and the seed writes through the Admin API, so every record passes the same validation, revision history and media processing as an editor's work.

Requirements: a migrated local database with the administrator created, `npm run dev:admin` running (Admin on 49101 with the API on 49102), `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the root `.env`, and `qpdf` on `PATH` for the sample PDF. Screenshots also need `npm run dev:web` and Playwright's Chromium (`npx playwright install chromium`). Set `ALLOW_SHOWCASE_SEED=true` for each seed run. The seed and the capture refuse `NODE_ENV=production` and any Admin origin that is not localhost. Both accept `--admin-origin` (default `http://localhost:49101`); the capture also accepts `--web-origin` and `--screenshot-dir`, and the seed accepts `--screenshot-dir`. These are command-line options, because the Turborepo configuration does not declare environment variables for them.

Generate the showcase in this order:

1. `ALLOW_SHOWCASE_SEED=true npm run showcase:seed` creates the tags, the categories (Template Guides, Editing, Media and Site Building), the supplementary media (licensed photographs and a sample PDF), the posts and pages, the Homepage composition, the site description and the menu items.
2. `ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run showcase:capture -- --web-origin=http://localhost:49100 --admin-origin=http://localhost:49101` captures the public and Admin screens into `.notes/showcase-screenshots/`. It switches the Appearance template only while it captures the public pages, then restores it, even when a capture fails. Each capture that fails is listed at the end, and the command exits with an error. `--only name1,name2` refreshes a subset of the captures and leaves the other files unchanged; an unknown name fails the command.
3. `ALLOW_SHOWCASE_SEED=true npm run showcase:seed -- --screenshots` imports the captures into the media library and attaches them: cover images for eight articles, and inline screenshots for nine articles. Six Admin screens illustrate the articles that describe the Admin (the post editor, the Posts list, the working revisions, the Media Library, the Homepage editor and the SEO and Discovery settings). Only the Admin captures that the dataset places are imported; the others stay in the capture folder.

To install into a database an editor already uses, pass `--skip-settings` to leave the site description and the Homepage composition unchanged. `--replace-homepage` saves the demo composition over an edited Homepage: it is saved as a draft, published, and every earlier revision is kept. Use it only once, deliberately.

Reruns are safe. Records are matched by slug, file name, tag name, folder path and menu target, and a match is left as it is, so editorial changes survive. The site description is replaced only while it still holds the installation placeholder. The Homepage composition is written only while the Homepage has its installation revision and no later one. A cover is replaced only while it still holds a seeded photograph, and each inline screenshot is inserted once. The showcase creates no further accounts, so every post is credited to the administrator.

The API limits record creation to 30 per user every ten minutes, and the seed waits for the `Retry-After` period and continues. A first run therefore takes about twenty minutes. The limit is not changed for the seed.

Licences and attribution for the photographs are listed in `scripts/showcase/assets/SOURCES.md`. Each photograph's caption carries its creator and licence.

If a media metadata edit fails with a database error under the restricted runtime role, check that the `runtime_permissions` migration has been applied. Its column grants are part of the migration history, so a database provisioned from migrations receives them automatically. Verify with `has_column_privilege('nextpress_dev_api', 'public."Media"', 'updatedAt', 'UPDATE')`, which must be true. Do not apply the grant by hand as a substitute for the migration.

Known limits of the showcase:

- The showcase categories are assigned by the seeder through the same update the editor uses. Revisions written before taxonomy history was recorded carry no tag or category record, so restoring them keeps the current assignments.
- Two providers are embedded, YouTube and Vimeo. Spotify, SoundCloud and Bluesky are described in the articles but not embedded, because no suitable public reference was verified.
- The screenshots are captured at the desktop, tablet and mobile widths named in the capture script, in light mode only.
- An inline screenshot is replaced when the dataset changes its screen, and the seeder removes the earlier showcase screenshot from that article. Other editorial images are left alone.
- The seeder keeps an existing media file with the same name, so a recaptured screenshot does not replace the file already in the library. To replace one, use `--refresh-screenshots` as described below. A changed capture is installed with `ALLOW_SHOWCASE_SEED=true npm run showcase:seed -- --refresh-screenshots=name1,name2`, after `showcase:capture -- --only` has rewritten it. The new file is uploaded under the same name, every cover and inline image that used the old record moves to it, and the old record is deleted only when nothing uses it. A revision that still records the old file keeps it, and its title then starts with "Superseded". The Magazine homepage captures were refreshed this way after the byline fix and the category sections.
- The Admin gallery editor and the post editor's author line show raw media identifiers and "Unassigned" for the private-draft view. This is a product defect in the private-draft mapping, not a screenshot choice; the gallery screenshot is therefore not used in an article.
- The Users screen is not captured or imported.
- Scheduled articles become public when their time arrives. The seed sets them 14 and 35 days after the seed runs.

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test:scripts
npm test
npm run build
npm run prisma:validate
npm run openapi:validate
```

Readability spacing is checked by `npm run lint:readability`, which also runs inside `npm run lint`; the conventions are in the [readability reference](../.agents/skills/nextpress-readability/references/source-conventions.md). Format a subset of files with `npx oxfmt --write path/to/file.md`. The pre-commit hook runs lint-staged, which formats, checks readability and lints staged files; it does not replace the checks above before a release.

Use workspace lint and tests for focused changes, for example `npm --workspace admin run lint` and `npm --workspace admin test`. `npm test` does not provision PostgreSQL. API database integration tests are opt-in and must use guarded disposable runners, never a shared or production database.

For database and browser integration suites, use the commands in the owning workspace README and the E2E commands below. Guarded runners create run-owned resources and clean up only resources whose ownership they verify. Keep the documented ports free; do not clean up by name prefix or prune Docker resources.

### End-to-end tests

Playwright specs live in `e2e/`. Each run provisions a disposable PostgreSQL database (`nextpress_e2e`), applies migrations, seeds the demo and raw-format E2E content (`e2e/content-fixtures.ts`), and creates one disposable administrator per spec file (`apps/api/scripts/e2e-identities.ts`). Specs share one API, Admin and Web server session per run, so the three servers start once for the shared session instead of once per spec file. Each spec file signs in as its own administrator (`e2e/admin-session.ts`), so per-user mutation budgets, which live in the API process, are not shared across files. The Media Library specs (`e2e/media-library.spec.ts`, `e2e/media-library-editing.spec.ts` and `e2e/media-library-lightbox.spec.ts`, with shared helpers in `e2e/media-library.support.ts`) still start a fresh session per test, as before, because they share one identity and their uploads draw on the 30-per-10-minutes creation budget.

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

- `ci.yml` runs on every pull request and master push: dependency audit, formatting, lint, script tests, Prisma validation, typecheck, coverage, build, the guarded PostgreSQL content and security suites, and the default E2E group (`@smoke` and `@critical`, Chromium only). It does not run the functional group, so each smoke or critical test runs once per push. Version-tag pushes run the complete configured regression (every spec in every project, plus the content and security suites) and a full `npm audit`, including development dependencies. This repository has no release publication workflow, so tag-triggered CI verifies a release after tag creation but cannot block an external publication process. `quality-gates` requires all of these jobs to succeed.
- `e2e-extended.yml` runs the functional group daily at 02:00 UTC (every Chromium spec, including responsive and `@visual` tests) and the full group weekly on Monday at 02:17 UTC (every spec in Chromium, Firefox and WebKit, plus the content and security suites). Only the full and cross-browser groups install Firefox and WebKit. Manual dispatch runs any group: `full`, `cross-browser`, `responsive`, `visual` or `functional`.
- Playwright browsers and their system libraries are installed by `.github/actions/install-e2e-dependencies`, which caches the downloaded apt packages between runs. Apt mirror throughput varies by runner, so a cache miss can take many minutes while a hit takes seconds.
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
- Known intermittent E2E failures under default-group load: `site-date-time.spec.ts` ("Settings saved." not visible within 5 s) and `media-library-editing.spec.ts` (canvas pixel check timeout). Both passed when rerun alone. The development server also logs intermittent `admin.upstream.failed` 503 responses during group runs. Do not raise timeouts or add retries to hide these; record the output and investigate separately.
