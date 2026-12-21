# Deployment

NextPress supports a self-hosted topology using the standalone Next.js builds for API, Admin and Web, PostgreSQL and API-owned file storage. Deployment, storage and restore have not yet been verified in a production topology; no capacity or production-readiness claim is established. Vercel and CDN support are unassessed optional targets.

## Configuration and trust boundaries

Provide the API with a production PostgreSQL URL, a unique strong Better Auth secret, exact trusted origins and production application URLs. Keep credentials server-side and out of client bundles and logs. Web reads public API projections and does not receive database credentials. Admin forwards authenticated same-origin requests to API.

Use the environment templates in each app as the source for required variables. Set `MEDIA_STORAGE_ROOT` to a private, writable, durable location outside public directories. Preserve it with PostgreSQL backups. All API instances sharing media must use the same private storage and database until an alternative storage adapter is selected.

## Database and release sequence

Use the supported Prisma migration history. Verify a clean install and supported upgrade before release; back up and restore the database and media as a pair. Run migrations as a controlled release step with the migration identity, never the restricted runtime identity. Preserve custom PostgreSQL objects and retained editorial data. The database baseline work may propose a cutover but does not authorize destructive schema changes; see the [Roadmap](roadmap.md#remaining-work).

Provision runtime permissions for the operations used by the API. In particular, a role restricted to column-level `Page` updates must be allowed to update `readingMinutes`, `editorialLabel` and `homepageComposition` along with the other editable publication fields. Verify these grants on the deployment target before enabling writes; the disposable test role is not a production provisioning mechanism. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

### Post-migration data steps

Migrations that add derived data need an explicit step after `prisma migrate deploy` in the same release. Run it with the API runtime configuration and stop the release if it fails.

- **Reading time (migration `20261220100000_page_reading_minutes`).** Run `npm --workspace @nextpress/db run backfill:reading-minutes` once. The script recomputes `Page.readingMinutes` from stored content for every page and post, in id order, and writes only changed values. It is idempotent: a second run reports zero updated rows. Until it has run, existing stories show no reading time; new and edited stories are calculated on save.
- **Homepage and announcement (migration `20261220110000_homepage_announcement_settings`).** No data step. The announcement settings column keeps the announcement hidden by default. The old homepage setting column is no longer read; it is retained until the owner approves its removal.
- **Home page sections (migration `20261220140000_homepage_sections_ownership`).** Copies the Minimal and Magazine carousel visibility and the Magazine featured layout from `SiteSettings.templateSettings` onto the single Home page composition. Values are copied, not reset, and the old Appearance keys remain in the database (they are ignored). If the site has no Home page, nothing is copied; the values are retained in the database but have no effect until a Home page is created, and a Home page created later uses the defaults. No data step is needed.
- **Homepage composition on the Home page (migration `20261220130000_homepage_composition_on_page`).** Adds `Page.homepageComposition` and `PageRevision.homepageComposition`, and copies a configured `SiteSettings.homepageSettings` value onto the single Home page when that page has no composition. No data step is needed; a configured installation keeps its homepage.
- **Editorial labels (migration `20261220120000_editorial_labels`).** No data step. Existing stories have no label.

Include the reading-time step in every upgrade, including the first upgrade of a restored backup, before the public site is reopened.

## PDF requirements

The API requires patched qpdf 12.4.2 or a compatible later release on its process PATH. Configure the reverse proxy for PDF request bodies up to the API's 10 MiB per-file limit. Upload validation fails closed if qpdf is unavailable. PDFs are not rendered by the application; downloads use attachment headers, `nosniff` and `no-store`. Structural inspection is not malware scanning or comprehensive PDF sanitization.

## Operations to verify

- Shared ingress, request/body limits, rate limits, trusted origins, cookies, security headers and OAuth origin validation.
- Database and media backup retention, paired restore drills, migration recovery and runtime permissions.
- Media filesystem identity, isolation, durability, cleanup/reconciliation and recovery after interrupted writes.
- Health/readiness probes, log retention, alerting, secret rotation and request correlation in the selected topology.
- Resource limits, database connection capacity and representative Web performance before making capacity claims.
- Public caching only after invalidation preserves publication revocation and preview isolation; current API delivery is `no-store`.

Private-draft functionality remains disabled outside development/test. Do not enable it from an environment flag alone. No unattended scheduler is installed. Operational security and release readiness include deployed verification and release runbooks. See [Development](development.md) for local database targets and [Architecture](architecture.md) for ownership boundaries.
