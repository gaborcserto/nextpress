# Deployment

NextPress supports a self-hosted topology using the standalone Next.js builds for API, Admin and Web, PostgreSQL and API-owned file storage. Deployment, storage and restore have not yet been verified in a production topology; no capacity or production-readiness claim is established. Vercel and CDN support are unassessed optional targets.

## Configuration and trust boundaries

Provide the API with a production PostgreSQL URL, a unique strong Better Auth secret, exact trusted origins and production application URLs. Keep credentials server-side and out of client bundles and logs. Web reads public API projections and does not receive database credentials. Admin forwards authenticated same-origin requests to API.

Use the root [`.env.example`](../.env.example) as the reference for required variables. Each deployed application (API, Admin and Web) receives only its own variables from its platform, as described in [Environment files](development.md#environment-files). Set `MEDIA_STORAGE_ROOT` to a private, writable, durable location outside public directories. Preserve it with PostgreSQL backups. All API instances sharing media must use the same private storage and database until an alternative storage adapter is selected.

## Database and release sequence

Use the supported Prisma migration history. Verify a clean install and supported upgrade before release; back up and restore the database and media as a pair. Run migrations as a controlled release step with the migration identity, never the restricted runtime identity. Preserve custom PostgreSQL objects and retained editorial data. The database baseline work may propose a cutover but does not authorize destructive schema changes; see the [Roadmap](roadmap.md#remaining-work).

Provision runtime permissions for the operations used by the API. In particular, a role restricted to column-level `Page` updates must be allowed to update `readingMinutes`, `editorialLabel` and `homepageComposition` along with the other editable publication fields. Verify these grants on the deployment target before enabling writes; the disposable test role is not a production provisioning mechanism. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

### Fresh installation

The V1 schema is a single initial migration. Pre-release development databases cannot be upgraded in place. For a new installation:

1. Deploy the schema with the migrator role: `npm run prisma:deploy`.
2. Create the administrator and required system records with the API runtime configuration: `npm --workspace api run bootstrap:admin`. This creates the roles, site settings, the configured administrator, and the Homepage. It is safe to repeat; an existing password is never replaced.
3. Optionally load demo pages and tags into a local or development database with `npm run db:seed:demo`. The command is refused in production and for targets it does not explicitly permit.

No further data step is needed before the public site is opened.

## PDF requirements

The API requires patched qpdf 12.4.2 or a compatible later release on its process PATH. Configure the reverse proxy for PDF request bodies up to the API's 10 MiB per-file limit. Upload validation fails closed if qpdf is unavailable. PDFs are not rendered by the application; downloads use attachment headers, `nosniff` and `no-store`. Structural inspection is not malware scanning or comprehensive PDF sanitization.

## Maintenance responses

For planned maintenance, the edge proxy answers every request with HTTP 503, a `Retry-After` header and the static page for the active template in `apps/web/public`: `maintenance-magazine.html` (Magazine) or `maintenance-minimal.html` (Minimal). Use the template shown in the admin appearance settings. Use `maintenance-generic.html` (the Admin-style page) when the active template has no maintenance page of its own. Set `Retry-After` to the expected delay in seconds, or to an HTTP date.

The pages need no application, API or network request, and they use inline CSS. Serve them from the proxy's own file root, as in the example below, and not through the Next.js application: the application's `style-src 'self'` policy blocks inline styles, so the page would appear unstyled. Edit the expected return time in the `expected-back` element of each file.

```nginx
server {
    # TLS and the other settings of the public server block.

    error_page 503 @maintenance;

    location / {
        return 503;
    }

    location @maintenance {
        root /opt/nextpress/apps/web/public;
        try_files /maintenance-magazine.html =503;
        add_header Retry-After "3600" always;
        add_header Cache-Control "no-store" always;
    }
}
```

Replace `/opt/nextpress` with the deployed path and `maintenance-magazine.html` with `maintenance-minimal.html` for a Minimal site. Keep the 503 status; do not redirect to the file, which would return a successful document status. This example has not been run against nginx in this repository; check it with `nginx -t` and a `curl -I` request before relying on it.

## Operations to verify

- Shared ingress, request/body limits, rate limits, trusted origins, cookies, security headers and OAuth origin validation.
- Database and media backup retention, paired restore drills, migration recovery and runtime permissions.
- Media filesystem identity, isolation, durability, cleanup/reconciliation and recovery after interrupted writes.
- Health/readiness probes, log retention, alerting, secret rotation and request correlation in the selected topology.
- Resource limits, database connection capacity and representative Web performance before making capacity claims.
- Public caching only after invalidation preserves publication revocation and preview isolation; current API delivery is `no-store`.

Private-draft functionality remains disabled outside development/test. Do not enable it from an environment flag alone. No unattended scheduler is installed. Operational security and release readiness include deployed verification and release runbooks. See [Development](development.md) for local database targets and [Architecture](architecture.md) for ownership boundaries.
