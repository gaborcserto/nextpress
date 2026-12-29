# Roadmap

This is the canonical v1.0 plan. It records remaining scope and release requirements, not dates. Current implemented behavior is described in [Features](features.md); private audit evidence remains in ignored `.notes/audits/`.

## Product scope

v1.0 is a production-ready, self-hosted CMS for a blog and general-purpose website. Its public website provides two implemented templates, Minimal (the default) and Magazine, replacing the earlier Classic and Modern presets. Remaining public work is the verification listed under [Public website acceptance](#public-website-acceptance).resets. The target includes a homepage with featured content, Posts, general Pages and Gallery Pages, responsive video embeds, navigation and footer, search and SEO, light/dark themes, and responsive accessible layouts. Admin supports editorial content, media, taxonomy, navigation, Profile, Settings, Users and OAuth. English and Hungarian interfaces, WCAG 2.2 AA, security, measured performance, database and recovery readiness, and operator/editor documentation are release requirements.

### Optional and deferred

- Optional for v1.0: social media embeds, global Admin search, and Vercel as an additional deployment target. The homepage carousel and editorial sections are implemented, and the Homepage has a dedicated editor under Site with a base content choice (latest stories or one standard page) and a chosen section order (HOME-01).
- Outside mandatory scope: standalone Galleries management, advanced image editing, general-purpose digital asset management, visual page builders, plugin systems, multisite, e-commerce, AI features, additional presets, secure PDF viewer, and production activation of private drafts, autosave and scheduled release.
- A dedicated publishing calendar is deferred to a future milestone. Admin links the Dashboard Up next card to the Scheduled filter of the Posts and Pages lists until then.
- Live Preview GIF playback in rich text and structured blocks remains deferred; those previews show a static first frame. Gallery and cover contexts retain their existing GIF behavior.

## Remaining work

P1 items block release. P2 items are required before release but can be scheduled around P1 work. Optional items do not block release unless scope changes.

| Priority | Work                                | Acceptance summary                                                                                                                                                                                                                    |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | Responsive video embeds             | Support a limited approved provider set with strict URL validation, sandboxing, privacy-conscious defaults, compatible CSP and responsive rendering. No arbitrary server fetch or user-supplied iframe markup.                        |
| P1       | Editor media tools                  | Complete image insertion and replacement, suitable presentation controls, and integration with supported video and gallery content. Preserve serialization, validation, revisions, keyboard use, recovery, preview and authorization. |
| P1       | Admin settings and users            | Complete Profile, Settings, Users and OAuth flows, including localized accessible forms, validation and recovery.                                                                                                                     |
| P1       | Public website acceptance           | Minimal and Magazine are implemented; complete the reference fidelity, cross-browser and accessibility evidence listed under Public website acceptance.                                                                               |
| P1       | Self-hosted deployment              | Select and verify the reference topology, durable database and media storage, backups, restore and operational procedures.                                                                                                            |
| P1       | Database baseline                   | Assess persistence consolidation and prepare a safe install and upgrade plan. Preserve custom objects and editorial data; no destructive cutover without an approved plan.                                                            |
| P1       | Operational security                | Verify ingress, request limits, storage isolation, crash recovery, secrets, audit retention, deployed origins, OAuth and paired database/media recovery.                                                                              |
| P1       | Accessibility review                | Review Admin and Minimal/Magazine against WCAG 2.2 AA with automated and manual evidence, including keyboard, zoom/reflow, reduced motion, forced colors and supported screen readers.                                                |
| P1       | Documentation and release readiness | Complete installation, configuration, upgrade, backup/restore, editor/admin guides and known limitations. Rehearse a fresh install and supported upgrade; verify deployment, logging and monitoring.                                  |
| P2       | Maintainability and testing         | Review maintainability by responsibility, preserve coverage while improving integration/E2E reliability, and update the obsolete Document Library browser journey.                                                                    |
| P2       | Standards and security review       | Complete the standards review, resolve or explicitly disposition retained boundary concerns, and perform an independent final security and maintainability review.                                                                    |
| P2       | Performance review                  | Measure Core Web Vitals, image delivery, pipeline cost, caching and revocation, query plans and capacity before optimization.                                                                                                         |
| P2       | Release repository checks           | Verify hosted release protections, secrets handling and release artifacts.                                                                                                                                                            |

MEDIA-02D and MEDIA-02E acceptance is complete. Authenticated development-runtime review verified live library search, MIME filtering, filename sorting and retry, plus Media details loading, editing, reference display, copy and image preview. A forced metadata-request outage showed one request per open, a visible error and explicit Retry recovery without automatic duplicate requests. The existing `bunny.jpg` identity, storage key, original bytes and published cover reference were preserved. A guarded PostgreSQL integration test calls the metadata service as the restricted `nextpress_dev_api` role against a legacy-shaped media row; additive column-level grants cover only the retention relations and aggregate snapshots the service reads. Rendered review covered English/light desktop and Hungarian/dark mobile states; private screenshots are retained under `.notes/admin-redesign/media-02d-visual/`. Guarded E2E verification applied the migration history in effect at that time (30 migrations, since consolidated into the initial schema and runtime permissions migrations) and preserved 12 legacy records. Folder workflows passed in Chromium, Firefox and WebKit; Gallery Page/lightbox behavior and live library search, filtering, sorting and pagination passed in the guarded browser suites. The existing five focused Chromium media tests had four passes and one stale-fixture failure; after correcting that fixture, the cover replacement/removal test passed separately.

Responsive video embeds: feature acceptance is recorded. Deployment checks, including YouTube playback on the public domain, are listed in [Deployment](deployment.md#embed-and-live-preview-deployment-checks). Private-draft recovery with an embed has no E2E coverage, because private editing needs the guarded rehearsal configuration that the standard runner does not provide.

## Open decisions

- Whether to accept or defer the standards review recommendations and remaining maintainability criteria.
- Approval and configuration details for environment-only OAuth credentials.
- Supported deployment targets and the reference self-hosted topology, including durable media storage.
- Whether private drafts, autosave and scheduled release should be enabled in production.
- Whether any persistence cutover, migration baseline or immutable-history retention change is acceptable.
- Supported browsers and assistive technologies.
- Whether optional homepage slider, social embeds or global Admin search should enter v1.0 scope.

## Public website acceptance

Minimal and Magazine are implemented as the public templates. Acceptance is partial; the evidence and open items are:

- **Layout:** no horizontal overflow at 320, 360, 390, 768, 1024, 1280 and 1440 px in either template, checked by the public layout suite and a probe of the production build. Text enlarged to 200% reflows without overflow at 320, 390 and 768 px.
- **Browsers:** the public visual acceptance suite passes in Chromium, Firefox and WebKit. It captures home, posts, article, gallery, standard page, search with results and without, tag and category archives, and not-found, for both templates in light and dark at the acceptance widths.
- **Visual review:** the Minimal and Magazine headers, the Magazine carousel controls and slides, the Magazine article, and the gallery were compared with the V32 and V28 references. Discrepancies that were found have been corrected. Magazine's balance and briefs featured layouts have not been reviewed visually.
- **Verified in this closure pass:** Magazine balanced and briefs featured layouts, expanded search panels, a second posts page, and the 404 page for both templates in light and dark, captured by the acceptance suite in Chromium, Firefox and WebKit. Forced-colors rules and loading placeholders are built but not yet visually reviewed.
- **Open before acceptance:** the Magazine featured layouts; a full side-by-side visual review of every public page against the references; the Media Library and Admin tab-control E2E failures recorded in the release checkpoint, which are outside the public template change set; and manual screen-reader, reduced-motion and forced-colors verification.
- **Deferred enhancements:** public author archives, uploaded site logos (the wordmark is the site name), and multiple gallery blocks per page. These are product scope decisions, not defects. Homepage composition (carousel, featured, latest, category sections, ticker and announcement) is implemented; see [Features](features.md#public-website). The Home page editor uses one composition panel with a switch per section, a two-column story and category picker, and Live Preview of unsaved composition. Remaining items are browser acceptance of that editor, the guarded content integration run, and owner-approved legacy cleanup of the retired homepage column and stale Appearance keys.

## Completed work

SEO and discovery is implemented: XML sitemap, RSS 2.0 feed, robots.txt, autodiscovery, the footer feed icon and the Admin SEO & Discovery settings, with the deployment indexing restriction. A sitemap index and category or tag feeds are deliberately not implemented.

The Admin interface redesign is implemented across the application, including its shell, dashboard, editorial workflows, media library, menus, taxonomy, users, settings, localization and shared controls. Related API, persistence and shared media work is implemented. Focused Admin unit tests and the production build pass; visual and browser acceptance coverage is not fully established by those checks, and outstanding acceptance requirements remain release work. Settings segmented navigation unification is deferred; the current Settings TabStrip and Taxonomy navigation remain. The Admin UI foundation was reviewed, daisyUI was removed, and project-owned controls were consolidated. Protected image variants, the shared image viewer and thumbnail behavior are integrated across Admin and public content. Known limits include static-first-frame GIFs in rich-text and structured-block Live Preview.

Historical reviews and verification records remain in Git history or ignored `.notes/`; this summary does not change their findings or status.

## Release readiness

### Feature complete

- All required P1 and P2 product work meets its acceptance criteria.
- Optional scope is complete under the same gates or explicitly deferred.
- No open P1 defect remains in implemented functionality, and known limitations are documented.
- English and Hungarian UI strings are complete for new work; scope decisions are recorded.

### Release candidate

- Feature work is complete, and performance, database, operational security, accessibility, final review and repository checks are complete.
- Open audit/security concerns are resolved or accepted with rationale; dependency audit and CodeQL are clean or triaged; release artifacts contain no secrets.
- Accessibility and performance evidence covers supported presets, themes, locales and interactions without claims beyond what was verified.
- Uncached lint, typecheck, unit, guarded integration/E2E, build and CI pass.
- Fresh install, supported upgrade, health/logging checks and paired database/media backup and restore pass in the reference topology.
- Documentation runbooks are complete and their commands have been executed.

### Stable v1.0.0

The candidate has no new P1/P2 defect during validation. Runbooks verify configuration, migrations, deployment, backup/restore, logging and monitoring. Release protections are in place and the tag is created from the verified commit. Claims remain limited to recorded evidence.
