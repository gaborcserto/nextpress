# Roadmap

This is the canonical v1.0 plan. It records remaining scope and release requirements, not dates. Current implemented behavior is described in [Features](features.md); private audit evidence remains in ignored `.notes/audits/`.

## Product scope

v1.0 is a production-ready, self-hosted CMS for a blog and general-purpose website. Design prototypes exist for Magazine, an editorial and news-oriented design, and a redesigned blog-oriented Minimal. Their application implementation is planned as the replacement for the current Classic and Modern presets. The target includes a homepage with featured content, Posts, general Pages and Gallery Pages, responsive video embeds, navigation and footer, search and SEO, light/dark themes, and responsive accessible layouts. Admin supports editorial content, media, taxonomy, navigation, Profile, Settings, Users and OAuth. English and Hungarian interfaces, WCAG 2.2 AA, security, measured performance, database and recovery readiness, and operator/editor documentation are release requirements.

### Optional and deferred

- Optional for v1.0: homepage slider, social media embeds, global Admin search, and Vercel as an additional deployment target.
- Outside mandatory scope: standalone Galleries management, advanced image editing, general-purpose digital asset management, visual page builders, plugin systems, multisite, e-commerce, AI features, additional presets, secure PDF viewer, and production activation of private drafts, autosave and scheduled release.
- Live Preview GIF playback in rich text and structured blocks remains deferred; those previews show a static first frame. Gallery and cover contexts retain their existing GIF behavior.

## Remaining work

P1 items block release. P2 items are required before release but can be scheduled around P1 work. Optional items do not block release unless scope changes.

| Priority | Work                                | Acceptance summary                                                                                                                                                                                                                    |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | Media Library folders               | Add database-backed virtual folders with nesting, navigation, moves, upload and picker context. Preserve asset identity, URLs, storage, references and variants. Validate authorization, cycles, batch behavior and safe deletion.    |
| P1       | Gallery Pages                       | Complete selection, ordering, save and publish through the existing Page workflow. Preserve reference-safe deletion, responsive variants, accessible descriptions and no-JavaScript links.                                            |
| P1       | Responsive video embeds             | Support a limited approved provider set with strict URL validation, sandboxing, privacy-conscious defaults, compatible CSP and responsive rendering. No arbitrary server fetch or user-supplied iframe markup.                        |
| P1       | Editor media tools                  | Complete image insertion and replacement, suitable presentation controls, and integration with supported video and gallery content. Preserve serialization, validation, revisions, keyboard use, recovery, preview and authorization. |
| P1       | Admin settings and users            | Complete Profile, Settings, Users and OAuth flows, including localized accessible forms, validation and recovery.                                                                                                                     |
| P1       | Public website redesign             | Deliver Minimal and Magazine, retiring Classic and Modern. Verify routes, themes, homepage and featured content, editorial content, navigation, search, SEO, media, responsiveness and accessibility.                                 |
| P1       | Self-hosted deployment              | Select and verify the reference topology, durable database and media storage, backups, restore and operational procedures.                                                                                                            |
| P1       | Database baseline                   | Assess persistence consolidation and prepare a safe install and upgrade plan. Preserve custom objects and editorial data; no destructive cutover without an approved plan.                                                            |
| P1       | Operational security                | Verify ingress, request limits, storage isolation, crash recovery, secrets, audit retention, deployed origins, OAuth and paired database/media recovery.                                                                              |
| P1       | Accessibility review                | Review Admin and Minimal/Magazine against WCAG 2.2 AA with automated and manual evidence, including keyboard, zoom/reflow, reduced motion, forced colors and supported screen readers.                                                |
| P1       | Documentation and release readiness | Complete installation, configuration, upgrade, backup/restore, editor/admin guides and known limitations. Rehearse a fresh install and supported upgrade; verify deployment, logging and monitoring.                                  |
| P2       | Maintainability and testing         | Review maintainability by responsibility, preserve coverage while improving integration/E2E reliability, and update the obsolete Document Library browser journey.                                                                    |
| P2       | Standards and security review       | Complete the standards review, resolve or explicitly disposition retained boundary concerns, and perform an independent final security and readability review.                                                                        |
| P2       | Performance review                  | Measure Core Web Vitals, image delivery, pipeline cost, caching and revocation, query plans and capacity before optimization.                                                                                                         |
| P2       | Release repository checks           | Verify hosted release protections, secrets handling and release artifacts.                                                                                                                                                            |

## Open decisions

- Whether to accept or defer the standards review recommendations and remaining maintainability criteria.
- Approval and configuration details for environment-only OAuth credentials.
- Magazine's final design scope, the default template, and behavior for settings saved under Classic or Modern.
- Supported deployment targets and the reference self-hosted topology, including durable media storage.
- Whether private drafts, autosave and scheduled release should be enabled in production.
- Whether any persistence cutover, migration baseline or immutable-history retention change is acceptable.
- Supported browsers and assistive technologies.
- Whether optional homepage slider, social embeds or global Admin search should enter v1.0 scope.

## Completed work

The Admin UI foundation was reviewed, daisyUI was removed, and project-owned controls were consolidated. Protected image variants, bounded backfill, the shared image viewer and thumbnail behavior were implemented and integrated into Admin, published content and authenticated Live Preview. The shared media overlay was established. Confirmed media-reference, retention and locking defects were remediated with guarded verification. Runtime and migration database roles remain separate. Known limits include static-first-frame GIFs in rich-text and structured-block Live Preview.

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
