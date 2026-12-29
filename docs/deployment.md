# Deployment

NextPress supports a self-hosted topology using the standalone Next.js builds for API, Admin and Web, PostgreSQL and API-owned file storage. Deployment, storage and restore have not yet been verified in a production topology; no capacity or production-readiness claim is established. Vercel and CDN support are unassessed optional targets.

## Configuration and trust boundaries

Provide the API with a production PostgreSQL URL, a unique strong Better Auth secret, exact trusted origins and production application URLs. Keep credentials server-side and out of client bundles and logs. Web reads public API projections and does not receive database credentials. Admin forwards authenticated same-origin requests to API.

Use the root [`.env.example`](../.env.example) as the reference for required variables. Each deployed application (API, Admin and Web) receives only its own variables from its platform, as described in [Environment files](development.md#environment-files). Set `MEDIA_STORAGE_ROOT` to a private, writable, durable location outside public directories. Preserve it with PostgreSQL backups. All API instances sharing media must use the same private storage and database until an alternative storage adapter is selected.

### Live Preview framing

Admin and Web are separate deployments, so Admin frames Web Live Preview across origins. Two variables make that work, and each is set on the application that reads it:

- `NEXT_PUBLIC_PREVIEW_ORIGIN` (Admin): the exact Web origin Admin embeds. Next.js inlines it into the Admin client bundle, so set it before `next build` and redeploy after changing it. Admin's Content-Security-Policy `frame-src` admits only that origin's `/live-preview` path.
- `PREVIEW_ADMIN_ORIGIN` (Web): the exact Admin origin allowed to frame `/live-preview`. Web reads it on each request in `apps/web/src/proxy.ts`, so changing it takes effect at the next deployment's start without a rebuild. The response carries `frame-ancestors <that origin>` only on `/live-preview`. Ordinary public pages keep `frame-ancestors 'none'` and `X-Frame-Options: DENY`.

Both values are exact origins: scheme, host and optional port, with no path, credentials or wildcard. A value that is not an exact origin is rejected. In production, plain HTTP is accepted only for `localhost`, `127.0.0.1` or `[::1]`. A malformed `PREVIEW_ADMIN_ORIGIN` fails the Web build when it is set during `next build`, because `next.config.ts` validates it. At run time, a missing or rejected value denies framing, so the preview shows as unavailable rather than widening the policy. A malformed `NEXT_PUBLIC_PREVIEW_ORIGIN` is dropped from Admin's `frame-src`, so Live Preview is unavailable until the value is corrected and Admin is rebuilt. Local development falls back to `http://localhost:49101` for `PREVIEW_ADMIN_ORIGIN`.

Preview framing does not change authentication, the preview session handshake, draft isolation or the `no-store` caching of preview responses.

### Search indexing, sitemap and feed

Set `NEXTPRESS_SEARCH_INDEXING=disabled` on a deployment that must not be indexed, such as a demo instance. The API, Admin and Web all read it, and any value other than `enabled` or an empty value restricts indexing, so a mistyped value fails closed. While restricted, every public page is `noindex` (meta robots, and `X-Robots-Tag: noindex, nofollow` from the Web proxy), `/sitemap.xml` is withdrawn, and Admin Settings shows the restriction and cannot override it.

`robots.txt` never blocks public pages, in any state. A crawler must be able to fetch a previously indexed page to see its `noindex`, so withdrawing indexing takes effect. Its only `Disallow` is `/live-preview`, which is not public content. The editable setting withdraws indexing through meta robots and the sitemap, not through `X-Robots-Tag`, because the Web proxy does not read site settings on each request. The RSS feed is not governed by indexing; it follows the RSS settings.

`SITE_URL` must name the public Web origin in production. Sitemap, robots and feed addresses are built from it, never from request headers. The API also needs it, because Admin shows full addresses from the API response; without it Admin shows the paths and disables the copy and open actions. Public `/sitemap.xml`, `/rss.xml` and `/robots.txt` answer 503 while the public API is unavailable rather than an empty document, and carry content-derived ETags so unchanged documents answer `304`. The sitemap lists the default-locale canonical address of each published post, page, the homepage, the public archives and the category and tag archives that have published items. The public content index reaches 10,100 items; a larger site fails the sitemap explicitly instead of publishing a partial list, and a single sitemap document is limited to 50,000 addresses. Sitemap indexes are not implemented. Because the sitemap is a single document, its item source is the public content index, which reaches 10,100 items (offset ceiling 10,000 plus a page of 100). A site past that window gets an explicit sitemap error until a sitemap index is introduced; the 50,000-address protocol limit is enforced the same way.

## Database and release sequence

The `initial_schema` migration creates `SiteSettings.discoverySettings`, a non-null JSON column defaulting to `{}`. Deployments that provision the runtime role with column-level privileges must also grant `SELECT` and `UPDATE` on `"SiteSettings" ("discoverySettings")` to that role. The migration adds no column grant, so a table-level grant covers the column automatically.

Use the supported Prisma migration history and treat released migrations as immutable; later schema changes are incremental migrations ([migration policy](development.md#migration-policy)). Verify a clean install and supported upgrade before release; back up and restore the database and media as a pair. Run migrations as a controlled release step with the migration identity, never the restricted runtime identity. Preserve custom PostgreSQL objects and retained editorial data. The database baseline work may propose a cutover but does not authorize destructive schema changes; see the [Roadmap](roadmap.md#remaining-work).

Provision runtime permissions for the operations used by the API. In particular, a role restricted to column-level `Page` updates must be allowed to update `readingMinutes`, `editorialLabel` and `homepageComposition` along with the other editable publication fields. Verify these grants on the deployment target before enabling writes; the disposable test role is not a production provisioning mechanism. Do not grant the runtime role schema ownership or access to `_prisma_migrations`.

### Fresh installation

The schema is the `initial_schema` migration followed by `runtime_permissions`. Pre-release development databases created from earlier migration histories are recreated or reconciled as described in [Development](development.md#existing-databases-and-migration-recovery). No installation has been released yet, so no compatibility upgrade path exists. For a new installation:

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

### Embed and Live Preview deployment checks

Automated tests use deterministic provider fixtures, and no CI test contacts a live provider. Mocked frames do not prove that a provider renders. Complete these checks on the real public origins before relying on embeds. Feature acceptance and these deployment checks are separate: the features are accepted when the automated suite passes; the provider behaviour below is accepted only when observed on the deployment.

- **YouTube playback on the real public domain (required first).** YouTube refuses playback to some embedding referrers, and a localhost origin cannot show whether it works. On the public Web origin, publish a Post with a YouTube video, open it, choose "Load YouTube content", and confirm the video plays with no "unavailable" or error 153 message. Also confirm that the article does not overflow at 320 px.
- **Vimeo playback.** Confirm playback on the public origin. The Vimeo embed documentation could not be retrieved while preparing this release, so its player behaviour is confirmed by observation only.
- **Spotify.** Track (152 px) and album (352 px) players render without clipping at 320 px, and the column keeps its width.
- **SoundCloud.** Track (166 px) renders. The 450 px set height and the 300 px minimum width are conservative choices that the public documentation does not state; confirm both look right.
- **TikTok.** Confirm that the consent prompt appears inside the frame and that the player continues after consent. Rate-limit errors (code 2005) are expected under load; the link remains available.
- **Bluesky.** Confirm a DID-addressed post renders at its fixed 480 px height. Handle-addressed links must stay link cards. The embed sends no height message, so the height is fixed.
- **Link-only providers.** LinkedIn, Facebook, Instagram, X and Threads show a link card, never a frame. Confirm each link opens the original post. LinkedIn embedding remains unverified; it is link-only until its embedding is verified on a live public post.
- **No third-party requests before activation.** With the network panel open, a page containing embeds sends no request to any provider host until a reader chooses Load.
- **Live Preview across origins.** With `PREVIEW_ADMIN_ORIGIN` set to the Admin origin and `NEXT_PUBLIC_PREVIEW_ORIGIN` set to the Web origin used in the production build, confirm that `/live-preview` returns `frame-ancestors` for exactly that Admin origin, that the Admin Live Preview shows the article, and that an unrelated origin cannot frame it.

Private-draft functionality remains disabled outside development/test. Do not enable it from an environment flag alone. No unattended scheduler is installed. Operational security and release readiness include deployed verification and release runbooks. See [Development](development.md) for local database targets and [Architecture](architecture.md) for ownership boundaries.
