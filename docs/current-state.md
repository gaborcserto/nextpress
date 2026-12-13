# Current implementation

Snapshot of `master` at `05a6804` (2026-12-13), reconciled with source, tests, configuration, Prisma models and recorded verification. The [roadmap](roadmap.md) owns remaining work and release criteria.

Status terms:

- **Implemented:** working end to end with meaningful verification.
- **Partial:** working, with material gaps listed.
- **Guarded:** implemented but disabled outside development/test rehearsal.
- **Pending verification:** implemented, but required evidence (usually deployment or release review) is missing.
- **Planned / Deferred:** not present.

A route, component, model or test alone does not make a capability implemented.

## Architecture and infrastructure

| Area                     | Status      | Evidence and limits                                                                                                                                                         |
| ------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspaces               | Implemented | Separate Next.js API, Admin and Public Web apps; `packages/db`, `shared`, `media-ui` and `eslint-config`. Turborepo coordinates tasks. See [architecture](architecture.md). |
| API layering             | Implemented | Route handlers, services and repositories in `apps/api/src`; Zod validation at the boundary; OpenAPI validation command.                                                    |
| Admin and Web boundaries | Implemented | Admin forwards same-origin requests to the API. Web reads anonymous `/api/public/*` projections and has no database credentials.                                            |
| Request logging          | Implemented | Request correlation and structured request logging with tests. Not a monitoring or tracing platform.                                                                        |
| Error handling           | Implemented | Localized Web and Admin recovery views and API HTML/JSON error presentation, verified against a real PostgreSQL outage (UI-ERROR-01B).                                      |
| Health and operations    | Partial     | Health and ping routes exist. Readiness versus liveness and deployment probes are unverified (API-003).                                                                     |
| Build output             | Implemented | All three apps build as Next.js `standalone` output.                                                                                                                        |

## Authentication and authorization

| Area           | Status               | Evidence and limits                                                                                                                                                                                                             |
| -------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication | Implemented          | Better Auth sessions in `apps/api/src/lib/auth`, with session and account policy tests.                                                                                                                                         |
| Authorization  | Implemented          | Server-side role and ownership checks for every protected route; `content-access.test.ts`. UI visibility is not the security boundary.                                                                                          |
| OAuth          | Partial              | Provider sign-in works when configured. Credentials come from stored provider settings with an environment fallback; environment-only resolution (SEC-OAUTH-01) awaits approval. Deployed-origin validation belongs to SEC-01B. |
| Phase 2 fixes  | Implemented          | Media reference, retention and locking defects (MED-C04A/B), upstream header stripping (ARCH-003) and confirmed SEC-01 findings were fixed in `822b8d7` with guarded PostgreSQL coverage.                                       |
| Ingress        | Pending verification | Rate limits, body limits, origin and cookie settings and security headers are tested locally; shared-ingress behavior in a real topology is a SEC-01B gate.                                                                     |

## Admin application

| Area                        | Status                  | Evidence and limits                                                                                                                                                                                                                                                  |
| --------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell and design system     | Implemented             | DS-01A–D components, shell, navigation and workspaces; light and dark themes; DS-01F scoped axe checks in Chromium.                                                                                                                                                  |
| Dashboard                   | Implemented             | API-backed editorial summary scoped by role (FUNC-05B).                                                                                                                                                                                                              |
| Content lists               | Implemented             | Server-side search, filters, sorting, pagination and URL state for Posts, Pages, Tags and Categories (FUNC-02B); adaptive table and card layouts.                                                                                                                    |
| Users, Settings and Profile | Partial                 | Working API-backed screens. Consistency, field-level validation and OAuth settings UX are open (ADMIN-04).                                                                                                                                                           |
| UI consistency              | Consolidated foundation | Admin uses owned tokens, buttons, form fields and feedback styles. Settings, Menus and Media share keyboard tab handling. The larger Menus and date picker structures remain QUAL-02 findings.                                                                       |
| UI foundation               | Implemented             | Admin-owned Tailwind CSS and native controls. daisyUI has been removed. Settings, Menus and media share a tab strip. Tag selection uses an editable combobox with keyboard navigation and a localized selection summary ([ADR-011](decisions/011-ui-foundation.md)). |
| Global search               | Planned                 | Optional SEARCH-01.                                                                                                                                                                                                                                                  |

## Editorial workflows

| Area                               | Status      | Evidence and limits                                                                                                                                                                                                               |
| ---------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing and explicit save          | Implemented | Default editor with version-checked save; Slate rich text plus structured blocks.                                                                                                                                                 |
| Publishing                         | Implemented | Draft, published and dated publication; future-dated content becomes public when due. Edits preserve publication unless changed.                                                                                                  |
| Live and Saved Preview             | Implemented | Uses the public Blog views and configured preset; snapshots are not placed in URLs or storage.                                                                                                                                    |
| Revisions                          | Partial     | `PageRevision` history and APIs exist. A complete user-facing revision and restore lifecycle is not established.                                                                                                                  |
| Private drafts, autosave, recovery | Guarded     | Working aggregates, autosave, recovery and conflict handling are complete for the rehearsal (FUNC-05A). Admission is off by default and limited to development/test; production activation needs separate decisions and evidence. |
| Scheduled release executor         | Guarded     | Pinned-revision release execution exists; no unattended scheduler is installed.                                                                                                                                                   |

## Posts, pages, taxonomy and navigation

| Area             | Status      | Evidence and limits                                                                                                                                                           |
| ---------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Posts and pages  | Implemented | Metadata, cover media, taxonomy and publication. Page types Standard, Home, Posts and Gallery ([ADR-001](decisions/001-page-type-designations.md)); other modeled types vary. |
| Page hierarchy   | Implemented | Parent and sibling order, cycle and depth checks, nested public URLs (FUNC-04).                                                                                               |
| Taxonomy         | Implemented | Typed tag and category associations; tag create/delete, read-only category discovery with usage counts.                                                                       |
| Navigation menus | Implemented | Database-managed nested Header, Footer and Minimal Sidebar menus, verified on disposable PostgreSQL and Chromium ([ADR-004](decisions/004-navigation-and-page-hierarchy.md)). |
| Documents        | Implemented | PDF library, picker and structured download block; attachment delivery (FUNC-03.2). A secure PDF viewer is deferred (FUNC-03.3).                                              |
| Site date/time   | Implemented | Site timezone and date/time formats; publication instants preserved ([ADR-005](decisions/005-site-timezone-and-publication-instants.md)).                                     |

## Media

| Area                         | Status      | Evidence and limits                                                                                                                                                                                                                                                                                                               |
| ---------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Library and uploads          | Implemented | Search, grid/list, batch upload, metadata editing, reference-aware deletion; JPEG, PNG, still WebP/AVIF and GIF (FUNC-03, FUNC-03.1). Lifecycle refinements remain (MEDIA-02D).                                                                                                                                                   |
| Image variants               | Implemented | Private WebP variants generated on upload, leased lifecycle, authorized delivery and a bounded resumable backfill (MEDIA-02A, 18 guarded PostgreSQL integration tests).                                                                                                                                                           |
| Galleries and covers         | Partial     | Ordered Gallery pages (up to 48 images) and cover selection. Dedicated gallery management and layouts are MEDIA-02E.                                                                                                                                                                                                              |
| Shared viewer and thumbnails | Partial     | `@nextpress/media-ui` modal and image viewer ([ADR-009](decisions/009-shared-media-ui-primitives.md), [ADR-010](decisions/010-image-viewer-and-thumbnail-contract.md)) open from the Admin Gallery field, Media details and published Gallery pages. Post content, covers and Live Preview do not use the viewer yet (MEDIA-02C). |
| Responsive public images     | Planned     | Variant-based responsive images in content and cards (MEDIA-02C).                                                                                                                                                                                                                                                                 |
| Video and social embeds      | Planned     | MEDIA-02F. No embed renderer exists.                                                                                                                                                                                                                                                                                              |
| Storage                      | Partial     | API-owned local filesystem under `MEDIA_STORAGE_ROOT` ([ADR-002](decisions/002-media-storage-and-delivery.md)). Durability, multi-instance sharing and backup are unverified deployment gates.                                                                                                                                    |

Live Preview plays GIFs only for Gallery images and covers; rich-text and structured-block GIFs preview as a static first frame.

## Public website

| Area                        | Status      | Evidence and limits                                                                                                                                                                                                                                                                |
| --------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes                      | Implemented | Homepage, post archives and details, managed and nested pages, tag/category archives, lexical search.                                                                                                                                                                              |
| Presets                     | Partial     | The Blog template ships Classic (default), Modern and Minimal with light and dark modes. The v1.0 target is **Minimal and Magazine**: Magazine is not implemented, and Classic and Modern are historical presets whose retirement is an owner decision. See [roadmap](roadmap.md). |
| Featured content and slider | Planned     | Part of WEB-UI-01; the homepage slider is optional.                                                                                                                                                                                                                                |
| Content isolation           | Implemented | Shared eligibility predicate (ARCH-02); public validation rejects private fields; media delivery rechecks publication.                                                                                                                                                             |
| Caching                     | Partial     | Public API requests use `no-store`; caching with preserved revocation is PERF-01 work.                                                                                                                                                                                             |

## Design system

Admin and Web own separate token sets ([ADR-006](decisions/006-design-system-foundations.md)). Admin uses Tailwind with project-owned tokens and component styles; Web uses CSS Modules and Server Components without a component library ([ADR-011](decisions/011-ui-foundation.md)). DS-01A–F are implemented with scoped Chromium verification; see the [design system plan](design-system-plan.md). The public token roles cover the three current presets; Magazine needs new preset values and the role mapping used by `@nextpress/media-ui`.

## Internationalization

Admin and Web interfaces are localized in English and Hungarian with typed message catalogs and localized error contracts (I18N-01). Content itself is single-language. Web route detection and prefix removal now use the same locale check (CODE-009). Admin locale consumers use provider state, with a cookie-backed fallback for provider-free tests.

## SEO and accessibility

| Area          | Status               | Evidence and limits                                                                                                                                                                                                                                                |
| ------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEO           | Implemented          | Metadata, canonical and Open Graph, `sitemap.xml` and `robots.txt` with tests. Dedicated SEO settings are a future candidate.                                                                                                                                      |
| Accessibility | Pending verification | WCAG 2.2 AA is the target ([ADR-008](decisions/008-accessibility-target.md)). Scoped axe checks, component tests and the MEDIA-02B viewer contrast and touch matrix pass in Chromium. No full audit, screen-reader or non-Chromium evidence; no conformance claim. |
| Performance   | Unverified           | No Core Web Vitals baseline or capacity benchmark (PERF-01).                                                                                                                                                                                                       |

## Testing and CI/CD

| Area           | Status              | Evidence and limits                                                                                                                                                                                       |
| -------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit/component | Implemented         | Vitest and Testing Library in every workspace.                                                                                                                                                            |
| DB integration | Implemented, opt-in | Guarded disposable PostgreSQL suites; ordinary `npm test` does not provision a database.                                                                                                                  |
| Browser E2E    | Partial             | Guarded Playwright runs use Chromium for the main suite and Firefox and WebKit for tagged cross-browser journeys. `document-library.spec.ts` still uses the removed “Add PDF document” action (TEST-01D). |
| CI             | Implemented         | GitHub Actions: affected-workspace validation, agent-resource validation, production dependency audit and CodeQL. CI-01/CI-OPT-01 accepted.                                                               |
| Quality gates  | Implemented         | Oxfmt, ESLint, readability checks, typecheck and a Husky pre-commit hook ([ADR-007](decisions/007-quality-gates-and-verification.md)). The 48 non-null assertions and structural hotspots are QUAL-02.    |

## Database and deployment readiness

| Area               | Status               | Evidence and limits                                                                                                                                                   |
| ------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema/migrations  | Implemented          | Prisma schema and 27 committed migrations, applied with `npm run prisma:deploy`. A consolidated fresh-install baseline is assessed but not approved (DB-BASELINE-01). |
| Database roles     | Implemented          | Separate runtime and migration targets with `db:target` and `db:migration-target` checks.                                                                             |
| Backup and restore | Planned              | No rehearsed database-plus-media backup and restore procedure.                                                                                                        |
| Deployment         | Pending verification | Requirements are in [deployment](deployment.md). No target topology has been validated; self-hosting is the supported baseline and Vercel feasibility is unassessed.  |
