# Architecture

NextPress is an npm and Turborepo monorepo with three independently built Next.js applications and focused shared packages.

## Applications and ownership

- `apps/api` owns Better Auth, authoritative validation and authorization, API routes, domain services, repositories and database access.
- `apps/admin` is the authenticated editorial UI. It calls the API through same-origin forwarding; the UI is never the authorization boundary.
- `apps/web` renders the public site from API projections and has no database credentials.
- `packages/db` owns the Prisma schema, generated client integration, migrations and seeds for PostgreSQL.
- `packages/shared` contains browser-safe contracts genuinely shared across workspaces. `packages/media-ui` contains only the shared media modal and image viewer.
- Admin, API and Web keep their own feature and styling ownership. Shared packages do not imply shared application UI.

## Requests, authorization and public content

API route handlers validate untrusted input and authorize each protected operation on the server. Better Auth establishes session identity; role, ownership and resource authorization are separate checks. Database constraints, transactions, locks and rate limits remain part of the boundary.

Web reads public API projections. The API determines published eligibility using status and publication time, including eligible Page ancestry and exact supported media references. Public media requests recheck that eligibility; responses use `no-store`. This preserves revocation and avoids leaking private editorial data. Web validates responses but cannot grant access.

Admin media and preview requests use authenticated API paths. A preview snapshot is held in the existing authenticated session/origin channel; media access is restricted to snapshot references. Preview data is not placed in public URLs or browser storage.

## Content and persistence

Pages and Posts are the editorial records. Page layout values identify Standard, Home, Posts and Gallery behavior; public appearance (the active template, its settings and colour mode) is a separate Web setting stored in `SiteSettings` as `websiteTemplate` and `templateSettings`. A published Home Page has one database-enforced slot. Legacy Page values such as HOMEPAGE and LISTING remain ordinary content until explicitly converted. Nested paths use eligible ancestry; the legacy /pages/:slug route remains compatible. Menus store stable content references and resolve current public destinations; imported legacy placements remain readable while the managed menu projection serves the public shell.

The default editor uses explicit, version-checked saves. Revisions and private working aggregates coexist. Private autosave/recovery and scheduled-release execution are guarded rehearsal capabilities, not production features; no background scheduler is installed. Database baseline work must preserve supported upgrades, retained data and recovery before any cutover. No migration squashing or destructive change is implied by the roadmap.

Persist publication timestamps as instants. Site timezone and date formats affect editor input and display, not stored instants. Admin resolves daylight-saving gaps and repeated local times before submitting the ISO instant; API and public eligibility compare absolute times. Keep the existing Temporal polyfill until the supported runtime and browsers provide equivalent behavior.

## Media and files

The API owns the private local media store and media metadata. Existing asset IDs and storage keys are stable; content references, access checks and restrictive relations protect deletion. Image variants are private WebP derivatives of the current source, exposed through authorized descriptors and URLs. Delivery never generates variants. Shared viewer hosts choose URLs and own authorization; `media-ui` owns overlay interaction only.

Public images use the existing API/Web delivery paths instead of Next.js optimization because optimizer caching cannot preserve immediate publication revocation and protected source authorization. Public and preview images retain intrinsic dimensions and responsive candidates. GIF playback uses the canonical file where allowed; rich-text and structured-block Live Preview remains a static first frame.

Virtual folders are database-backed organizational metadata with a self-referencing parent and optional `Media.folderId`. Root assets use a null folder association. Folder operations do not change asset IDs, URLs, storage keys, references or variants; folder deletion is permitted only when it has no child folders or assets. The incremental migration preserves existing assets at root. Folders never determine public gallery membership.

PDFs are stored as Media assets with a separately validated delivery contract. Upload validation requires qpdf; the API does not render PDFs or fetch embedded resources. Public delivery requires an exact reference from due published content. See [Features](features.md#media-and-documents).

## Enduring decisions

- Editorial mapping is independent of database and backfill entry points; changes to serialized snapshots must preserve backfill and live-writer reference/fingerprint behavior.
- Page URLs preserve legacy `/pages/:slug` access and use current eligible ancestry for canonical nested paths. Page hierarchy and menu hierarchy are independent.
- Public appearance is validated by `AppearanceSchema` (shared) at the Admin write boundary. The public read uses a looser wire shape so that an unknown stored identifier normalises to the default on read instead of failing the page; top-level keys stay strict.
- The public Web has two independent templates. `apps/web/src/templates/registry.ts` (server-only) resolves the active template; `client-views.ts` exposes client-safe views for Live Preview. Each template owns its shell, home, story, archive, search and tag views. Shared behavior lives in `apps/web/src/components`, and template CSS modules and `*.tokens.css` files own presentation.
- Public fallbacks form two layers. The Base layer (`app/global-error.tsx`, `app/error.tsx`, the shared not-found content in `components/public-status`) has no data dependencies and renders when the root layout or the active template cannot load. The template layer wraps the not-found page in the active shell when `getPublicStatusShell` can read settings, and otherwise returns the Base content. Root layout degrades to fallback settings on an unavailable API. Route loading placeholders are chosen by CSS from the `data-website-template` attribute, so they read no data. Route-level loading is not used on routes that can call `notFound()`, because streaming a loading shell first would return HTTP 200 for a missing page.
- Live Preview snapshots carry content and, for taxonomy and author, names only. The saved-revision snapshot resolves them on the API from the Page's author and taxonomy relations; the editor supplies unsaved tag names. Identifiers never reach the preview.
- Menus resolve stable IDs to currently eligible destinations. Unsaved menu edits stay in Admin; public reads remain request-scoped and uncached.
- PostgreSQL and Prisma remain the persistence baseline. The runtime role and migration role are separate; runtime access to `_prisma_migrations` is prohibited.
- Prisma uses its stable default relation loading. The PostgreSQL `relationJoins` preview was unnecessary for the affected projection; transaction-bound queries remain sequential on their single connection.
- Media storage is behind API-owned storage operations. Physical paths are private implementation details; an object-storage decision belongs to the self-hosted deployment work in the [roadmap](roadmap.md#remaining-work).
- Accessibility target is WCAG 2.2 AA for Admin and Public Web. Automated checks supplement manual keyboard, zoom/reflow, forced-colors, reduced-motion and screen-reader review; no conformance claim exists until release review passes.
- Admin and Public Web have separate design tokens and components. Only the focused media overlay is shared. See [Design system](design-system.md).

See the [roadmap](roadmap.md) for open findings, owner decisions and release criteria. The former numbered decision records are retained in Git history; current choices are summarized here and in the owning guides.

## Homepage composition

Revision history uses the existing `PageRevision` table for every Post and Page type, including Home, Standard and Gallery pages. `recordPageRevision` (`apps/api/src/lib/services/page-revisions.server.ts`) appends a revision inside the caller's transaction and skips a save whose revision-managed content, status and publication time equal the latest revision, so each save is atomic with its history. Writers call it from direct create and update (`createPageWithTags` and `updatePageWithTags` in `apps/api/src/lib/repos/page-aggregate.ts`, which delegate persistence to `page-persistence.ts`), from draft and lifecycle saves and restores in the working aggregate writer, and from the legacy manual save and publish actions. A restore always appends a revision (`createPageRevision`). Draft revisions have status `DRAFT`; the public Page row changes only on publication, so draft and published content stay isolated.

The editorial homepage belongs to the single Home-layout page. Its composition (carousel, featured, latest, category sections and ticker) is stored as `Page.homepageComposition` and follows that page's existing lifecycle: it is saved with the page, published with it, and recorded in `PageRevision.homepageComposition`. Public reads take the composition from the published Home page only; a draft, an unpublished page, or a missing page yields the automatic defaults.

- Authorization follows page editing. The composition is editorial content, so it does not require the administrator-only settings permission.
- Saving validates the layout (composition requires the Home layout) and checks that each referenced story and category exists. Visibility is applied on read, so a story that is unpublished later disappears from the homepage without a settings change.
- Announcements remain site-wide configuration under Settings (`SiteSettings.announcementSettings`).
- Live Preview of an unsaved Home page composition: the Admin resolves the draft through `POST /api/admin/homepage/preview` (editors only, nothing stored) and sends the resolved homepage with the preview snapshot. The preview uses it only when its template matches the one it renders. The same visibility rules apply, so a draft pick of an unpublished or scheduled story is never shown. The public homepage endpoint never accepts draft input.
- Carousel manual selections are stored as `carousel.contentIds`, one ordered list of published posts and standard or gallery pages. Compositions saved before this change used `carousel.postIds`; the shared schema reads that key into `contentIds` in the same order, so no data migration is needed and the next save writes `contentIds`. Public carousel slides are a discriminated union: `kind: "POST"` carries the post summary, and `kind: "PAGE"` carries only slug, title, layout and cover. Both are resolved on the server with the same publication filter, so drafts, scheduled and private content are never returned.
- Appearance settings (`SiteSettings.templateSettings`) keep the template choice, accent palettes, colour mode and sidebar visibility. Carousel visibility and the featured layout moved to the Home page composition in migration `20261220140000`; the Minimal and Magazine carousel visibility is stored per template inside the composition (`carousel.visibleOn`), so switching templates keeps each choice. Each section has an enabled flag; disabled sections are omitted from the public payload while their configuration is kept. The public homepage endpoint takes a `template` query parameter; the server resolves the sections that template renders.
- `SiteSettings.homepageSettings` is no longer read. It is kept only until the owner approves removing the column, to avoid a second source of truth on upgraded installations.
- Homepage exclusion lives in the shared composition resolver (apps/api/src/lib/public/homepage.server.ts): selectLatest excludes the post ids of the carousel and featured sections and never falls back to repeated stories. Public and Live Preview resolutions share it.
- Public site description: the About widget and the introduction show only the configured siteDescription, trimmed; a blank value hides both. No marketing fallback copy is used when the settings API is unavailable.
