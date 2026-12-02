# Roadmap

CODE-01 / BEST-01A is accepted with CONDITIONAL GO. BEST-01B.1 engineering guidance and validation/contract alignment is complete. BEST-01B.2 recommends GO and CODE-01 / BEST-01 closure, pending final owner acceptance. I18N-01 follows owner acceptance, then UI-01A/B, MEDIA-02, UI-01C, WEB-UI-01, ADMIN-04 and SEARCH-01. I18N-01 owns an additive localization-ready validation issue contract: stable allowlisted identifiers, existing path and message compatibility, domain-specific identifiers where needed, and a safe fallback for unknown codes. Accessibility and public SEO requirements remain acceptance inputs throughout. Production editorial activation and scheduling require independent security, deployment, and recovery readiness; performance, documentation completion, and release readiness follow their applicable gates.

STR-01.1–STR-01.8 and CI-OPT-01 are completed and accepted with GO. STR-01.9–STR-01.11 remain open pending recovery or approval of their criteria. Required branch protection, security, and production-readiness gates remain independent. The owner confirms that CI execution improved and the previously reported test reliability and preview startup issues were addressed; historical failures and the limitations of uncontrolled hosted comparisons remain part of the record. Further performance and cache measurements are optional monitoring.

Phase status is based on repository evidence and user-confirmed outcomes. This is a sequence, not a promise of dates. Audit phases produce findings; they do not authorize implementation by themselves.

## Remediation planning boundaries

The following groups organize remaining work without replacing the established
task IDs or implying that an incomplete audit has been accepted:

1. **Security and functional remediation:** investigate and address confirmed
   authorization, media-reference, editorial and data-integrity problems
   first, with focused regression coverage. Verify suspected problems before
   classifying them as defects.
2. **DB-BASELINE-01 — Persistence consolidation:** inventory active and
   transitional editorial storage, migrations and runtime callers; establish
   the target and safe upgrade, backup and recovery paths before retiring
   mechanisms or considering a migration baseline. Production private-editor
   activation and scheduling retain their independent readiness gates.
3. **Engineering quality and performance:** use the existing STR-01, TEST-01,
   PERF-01 and related workstreams. Measure performance before optimization and
   avoid investing in mechanisms selected for retirement.
4. **Independent verification and GIT-01:** assess release readiness and
   investigate repository hygiene, history and potential exposure without
   rewriting history or removing references absent separate authorization.

These are planning boundaries rather than rigid sequencing: urgent fixes can
precede persistence work, and dependencies may alter the order. The existing
product and design work remains in scope as already recorded; optional
enhancements are not made release requirements by this grouping.

Before public release, validate the media reference and deletion boundaries,
including legacy rich content, and resolve any confirmed authorization or data
integrity defects. Verify the small-image thumbnail response contract across API
and Web. These checks precede performance tuning and must preserve published
media revocation, protected previews, revision retention and transactional
locking. Production readiness also requires the existing security, deployment,
backup and recovery gates; a roadmap entry alone is not evidence that they pass.

DB-BASELINE-01 is an assessment and staged migration plan, not authorization to
remove tables or squash applied migrations. Compare clean installation and
supported upgrades, preserve custom PostgreSQL objects and retained data, and
rehearse backup and restore before proposing a cutover. GIT-01 evaluates
repository and history hygiene; history rewriting or branch removal requires
separate authorization.

The first release remains a usable blog and simple CMS. Keep the existing Page
publication authority and guarded editorial workflow. Phase 2 local remediation
is complete: MED-C04A and MED-C04B acceptance passed with guarded session,
proxy, restricted-role, retention and concurrency coverage; confirmed SEC-01
application findings and the reported development dependency advisory are
remediated. Production ingress, storage isolation, deployment permissions,
recovery and independent release review remain release gates. MEDIA-02B owns
thumbnail consumer contract and UI verification; MED-C03 remains deferred there
before MEDIA-02C integration. TEST-01 and CI-01 retain historical
preview reliability follow-up; PERF-01 owns measurement before optimization.
Database cutover and production private-editor or scheduler activation require
separate decisions, target-specific privilege and upgrade verification, and
demonstrated database/media recovery. GIT-01 release verification includes
distributed artifacts and hosted controls.

| Phase            | Objective and deliverables                                             | Status / dependencies                                                                                                                                                                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01A          | Security logging and request correlation                               | Completed; see [current state](current-state.md) and `packages/shared/src/request-correlation.ts`, API logging tests. Limitations: logs/correlation do not replace monitoring or tracing.                                                                                                                                                          |
| QUAL-01B         | Code quality and correctness improvements                              | Completed per `.notes/audits/nextpress-qual-01b-implementation.md`; root/workspace quality policy and checks are present.                                                                                                                                                                                                                          |
| ENV-01 / ENV-01B | Consolidate development environment and authoritative DB configuration | Completed per `.notes/audits/nextpress-env-01-implementation.md` and `nextpress-env-01b-implementation.md`; API `.env` is normal source, process overrides win, DB target inspection exists.                                                                                                                                                       |
| README-01        | Root README cleanup                                                    | Completed; concise intro, architecture, working Quick Start, and workspace guide links remain.                                                                                                                                                                                                                                                     |
| TEST-01          | Test stability and CI reliability                                      | Completed. Test details below; GitHub Actions success is user-confirmed, not independently queried here.                                                                                                                                                                                                                                           |
| DOC-01           | Project documentation, vision, and development tracking                | Current; this documentation set.                                                                                                                                                                                                                                                                                                                   |
| CI-01            | Reduce unnecessary CI time without weakening validation                | Completed; subsequent CI-OPT-01 optimization and verification are accepted with GO. The owner confirms improved execution time; hosted comparisons were not controlled.                                                                                                                                                                            |
| TEST-02          | Test quality, reliability, and performance audit                       | Audit completed; subsequent STR-01.8 reliability and test-quality work is accepted. The owner confirms the reported reliability issues were addressed; historical timeout causes were not conclusively established.                                                                                                                                |
| ARCH-02          | Centralize public-content eligibility                                  | Completed in `3ddc6eb`. See the [shared eligibility rules](architecture.md#data-and-security-boundaries).                                                                                                                                                                                                                                          |
| ARCH-03A         | Share legacy editor save coordination                                  | Completed in `3ddc6eb`. See [editorial persistence](architecture.md#editorial-persistence).                                                                                                                                                                                                                                                        |
| TEST-01A         | Improve private draft boundary coverage                                | Completed per project handoff and `1ed6dfb`.                                                                                                                                                                                                                                                                                                       |
| TEST-01B         | Improve test isolation and reliability                                 | Completed per project handoff and `cd0f390`. Production browser verification identified BUG-02.                                                                                                                                                                                                                                                    |
| BUG-02           | Make the publication date picker safe to server-render                 | Completed. Verified by Node SSR, hydration tests, and keyboard interaction in production Chromium.                                                                                                                                                                                                                                                 |
| UI-ERROR-01      | Unify Web, Admin, and API browser error pages                          | Completed. Production Chromium exercised Web and Admin recovery and API HTML with unavailable PostgreSQL. See [error handling](architecture.md#error-handling).                                                                                                                                                                                    |
| UI-ERROR-01B     | Isolate PostgreSQL outage and recovery verification                    | Completed. Guarded content/security suites passed (124 and 4 tests). The dedicated workflow verified normal operation, real database loss, JSON/HTML fallbacks, recovery, and disposable-resource cleanup.                                                                                                                                         |
| ARCH-03B         | Web reuse and verification efficiency                                  | Complete. ARCH-F10 resolved by TEST-01B fixture ownership changes and confirmed by focused consumer search; ARCH-F11 reviewed with no broad refactor justified. ARCH-F12 completed in `a5fab7e`. Authoritative ownership and verification policy are in `architecture.md` and `AGENTS.md`.                                                         |
| FUNC-01          | Functional completeness and repository structure audit                 | Audit completed. Publication and editor follow-ups shipped in `01c2171` and `3ddc6eb`.                                                                                                                                                                                                                                                             |
| FUNC-02A         | Establish Standard, Home, Posts, and Gallery page types                | Page-type foundation, homepage assignment, and Posts listing. Gallery media and navigation remain separate work. See [page concepts](features.md#page-concepts).                                                                                                                                                                                   |
| FUNC-02B         | Content management, metadata, and discovery                            | Admin lists for Posts, Pages, Tags, and Categories with server-side queries and URL state. See [Admin discovery](architecture.md#admin-discovery).                                                                                                                                                                                                 |
| FUNC-02          | Implement prioritized functional gaps                                  | Planned after audit findings and scope/priorities.                                                                                                                                                                                                                                                                                                 |
| FUNC-05A         | Editorial save, autosave, recovery, and conflict handling              | Complete for the guarded workflow. Production activation remains open. See [editorial persistence](architecture.md#editorial-persistence).                                                                                                                                                                                                         |
| FUNC-05A.1       | Align page-type Live Preview with public Web rendering                 | Complete. Standard, Home, Posts, and Gallery share the public Blog views and configured preset. See [editorial persistence](architecture.md#editorial-persistence).                                                                                                                                                                                |
| FUNC-05B         | Implement an API-backed Admin editorial dashboard                      | Complete for the default editorial workflow. See [Admin dashboard](architecture.md#admin-dashboard).                                                                                                                                                                                                                                               |
| FUNC-03          | Media Library and editorial image workflows                            | Completed locally. Verified library, editor, Gallery, preview, and deletion flows on disposable PostgreSQL and Chromium. See [media features](features.md#media) for the guarded editor and storage limitations.                                                                                                                                   |
| FUNC-03.1        | Extended image formats and native image capabilities                   | Complete. Verified WebP, AVIF and GIF on disposable PostgreSQL and Chromium, including the production Web build. Media delivery preserves publication-state revocation.                                                                                                                                                                            |
| FUNC-03.2        | Document Library and Document Picker                                   | Complete under revised acceptance criteria. PDFs are delivered as attachments.                                                                                                                                                                                                                                                                     |
| FUNC-03.3        | Optional Secure PDF Viewer                                             | Deferred.                                                                                                                                                                                                                                                                                                                                          |
| MEDIA-02A.1–4    | Generate, persist, deliver, and preview private image variants         | Complete per the media decision record; upload/lifecycle, authorized delivery and preview integration are implemented and covered by focused tests.                                                                                                                                                                                                |
| MEDIA-02A.5      | Bounded resumable variant backfill and retry                           | Implemented and verified on guarded disposable PostgreSQL with an isolated media root. Sequential keyset pages delegate to the existing lease-fenced lifecycle; operator confirmation, restricted-role checks, bounded execution, continuation and retry cursors are documented in the API operations guide. No automatic scheduling is installed. |
| MEDIA-02A.6      | Integration verification and operational documentation                 | Complete. Guarded lifecycle, reconciliation, upload/delivery and backfill verification passed 18 PostgreSQL integration tests with isolated storage and cleanup. Operational prerequisites remain separate from implementation completion.                                                                                                         |
| FUNC-04          | Navigation and page hierarchy                                          | Complete. Verified nested Pages, database menus, preview navigation, and the three Blog presets on disposable PostgreSQL and Chromium. See [the decision record](decisions/004-navigation-and-page-hierarchy.md).                                                                                                                                  |
| TIME-01          | Configurable timezone and date/time management                         | Timezone, date/time preferences, and publication-instant handling are implemented; see the [decision record](decisions/005-site-timezone-and-publication-instants.md). Remaining localized input and interaction refinements belong to later UI and internationalization work.                                                                     |
| NATIVE-01        | Native capabilities and dependency audit                               | Complete. See the [audit and implementation outcomes](native-capabilities-audit.md#implementation-outcomes).                                                                                                                                                                                                                                       |
| NATIVE-01A       | Parent lookup feedback and obsolete Admin reads                        | Complete. Verified localized feedback, retry, cancellation and hierarchy selection.                                                                                                                                                                                                                                                                |
| NATIVE-01B       | Web CSS Module conversion and Sass removal                             | Complete. Verified standalone Web build and Chromium appearance parity.                                                                                                                                                                                                                                                                            |
| NATIVE-01C       | ESLint dependency ownership and direct slug imports                    | Complete. Verified fresh install, config resolution and slug and routing behavior.                                                                                                                                                                                                                                                                 |
| NATIVE-01D       | Seed environment loader parity                                         | Investigation complete. Kept dotenv after verifying parsing differences on Windows and Linux.                                                                                                                                                                                                                                                      |
| NATIVE-01E       | Native Popover API trial                                               | Trial complete. Retained Dropdown after the [account disclosure trial](design-system-plan.md#native-01e--account-disclosure-trial).                                                                                                                                                                                                                |
| DS-01            | Admin and Public Web design system                                     | [Admin components, shell, and CMS workspaces implemented](design-system-plan.md). DS-01E and DS-01F are planned.                                                                                                                                                                                                                                   |
| CODE-01          | Official best practices and engineering standards review               | BEST-01A accepted; BEST-01B.1 complete; BEST-01B.2 recommends GO and closure pending final owner acceptance.                                                                                                                                                                                                                                       |
| PERF-01          | Performance audit                                                      | Planned. Includes image delivery measurements, cache lifecycle and invalidation, derivative requirements, and CDN readiness.                                                                                                                                                                                                                       |
| POST-DS-01J.5    | Runtime stabilization and Admin consistency                            | Partially implemented: navigation, editor, media, settings, and shared-control work has landed. Complete end-to-end acceptance and remaining interaction and localization work are not established; continue under the relevant Admin, media, and internationalization phases.                                                                     |

## Future Admin and publishing candidates

These are roadmap candidates for later prioritization, not approved implementation requirements. The SocialHub [API settings reference](https://social-media-dashboard-kit-code.vercel.app/settings/api) and [MUI X Date Time Picker](https://mui.com/x/react-date-pickers/date-time-picker/) are interaction and information-design references only; NextPress should continue using its existing design system. The Kit Review Admin screenshots supplied during design review are local visual references; no source URL was provided.

### Site branding and SEO

- Logo and favicon upload and management.
- Dedicated SEO settings, meta title templates, default descriptions and Open Graph image selection/upload through Media Library.
- Search indexing and canonical URL configuration.
- Public website preview or View Site action.

### Editorial workflows

- Explicit author assignment and management, with distinct creator and last-modified-by metadata.
- Author-based filtering, editorial activity history, recent activity dashboard and scheduled content overview.

### Public website features

- RSS feed and social profile links.
- Template-dependent reading progress indicator.
- Code syntax highlighting and image loading/performance configuration.

### Analytics and integrations

- Analytics provider configuration, privacy-aware visitor analytics, pageview and content performance statistics.
- External integrations, secure API key management and optional provider-based AI functionality.

### Community and publishing extensions

- Comments, moderation and spam protection.
- Newsletter subscriptions, email delivery provider configuration, double opt-in and subscriber management.

### Administration and portability

- Content export/import, backup/recovery workflows and integration management.

### Security-sensitive proposals

The following ideas need separate threat, privacy, authorization, audit and recovery review before any implementation decision: arbitrary custom head/body code injection; bulk destructive content deletion; external API credential storage; third-party script execution; analytics and personal data collection.

## TEST-01 evidence

The local report `.notes/audits/nextpress-test-stability-report.md` records a fix to asynchronous test synchronization and fake-timer interaction in `PrivateDraftBoundary` tests while preserving assertions and application behavior. It reports 430 Admin tests passed locally, three Admin V8 coverage runs, full Admin tests/lint/typecheck, and full monorepo `npm test` (with some Turbo cache reuse). GitHub Actions passing was subsequently confirmed by the user. These statements distinguish local report evidence from hosted CI confirmation; this document does not claim every suite was independently rerun uncached.

Further deferred test work retains the TEST-01 sequence; the previously completed TEST-01B isolation work remains historical evidence and does not establish completion of this further inventory:

- **TEST-01B — Inventory and coverage review:** inventory large, slow, duplicated and order-dependent suites; distinguish repeated setup from duplicated behavioral coverage. Identify critical integration, security, transaction and concurrency guarantees, non-obvious regression purposes, test boundaries and focused execution opportunities.
- **TEST-01C — Maintainability and isolation:** decompose oversized suites where justified, including separating the private-draft rehearsal into HTTP/publication, browser autosave/recovery and preview-layout coverage. Preserve guarded infrastructure, independent cleanup and existing security coverage; consolidate setup without shared mutable state and review fixtures, restoration, assertions, helpers, naming and structure.
- **TEST-01D — Integration and E2E reliability:** improve application lifecycle management and readiness diagnostics, address confirmed flake causes, and maintain deterministic synchronization and justified timeouts. Parallelize only with established isolation and capacity; retries and longer timeouts do not replace fixes.
- **TEST-01E — Performance and execution strategy:** measure setup, startup, execution, database operations, contention and cleanup separately; establish baselines and optimize infrastructure before removing valuable tests. Define local, pull-request, CI, full-rehearsal and release tiers, keeping critical integration and security checks at suitable pre-merge gates; evaluate parallelization with measurements.

TEST-01B/C/D remediation is complete for the working aggregate persistence,
private-draft rehearsal, and legacy backfill fence suites. Working aggregate
checks now run in focused save, history, publication, scheduling, readiness,
and writer suites. The readiness regression puts 100 rows before its target
and follows the inventory cursor for both the original and drifted source.
Legacy backfill checks separate SQL writer fences, operator execution, and
ownership and preflight. Fence cleanup is scoped to the acquired generation.

The private-draft rehearsal registers separate HTTP history, HTTP publication,
browser recovery, browser publication, and preview suites under one guarded
application lifecycle. Each preview uses its own draft and browser context.
The thumbnail case retains disposable media storage and owned media cleanup.
Shuffled focused runs passed 42 aggregate, 38 fence, and 28 private-draft tests.
The complete guarded content run passed 172 tests across both batches.
All 28 private-draft tests also passed after 94 persistence tests in the same
guarded cluster.

A recovered HOME draft can disable the page-type control. The earlier CI
browser timeout was not reproduced with its exact state.
TEST-01C and TEST-01D remain open for other suites. A lightweight structural
screen identified candidates in the Admin design, navigation, CMS and
authorization E2E suites and the quality-tooling tests. Assess their
responsibilities under TEST-01B/C and evaluate a non-blocking AST-based review
report before introducing a quality gate. The PostgreSQL adapter
concurrent-query deprecation remains unresolved.

The next media sequence remains UI-01B (minimal shared media UI foundation), MEDIA-02B (shared Admin and Public lightbox), MEDIA-02C (thumbnail and lightbox integration), MEDIA-02D (media library improvements), MEDIA-02E (dedicated gallery functionality), MEDIA-02F (safe video and social embeds), and MEDIA-02G (editor integration). MEDIA-02C depends on the backend and lightbox; no future phase is implemented by MEDIA-02A.

## CI-01 historical scope

At the original CI-01 baseline, GitHub Actions runs were reported at approximately 6–9 minutes. The planned assessment covered task durations, caching, duplicate work, workers, parallelism, affected-workspace execution, resource contention, stability, and cache invalidation.

The original target was roughly 3–5 minutes on typical changes, not a guarantee. CI-OPT-01 is now accepted with GO; additional comparable performance and cache measurements are optional monitoring. Required lint, typecheck, tests, coverage, builds, security checks, and appropriate full-repository verification remain applicable.

## FUNC-01 scope

Audit functional completeness across Admin, API, Public Web, DB, and shared contracts. Separately review directory organization, feature boundaries, screens/forms, reusable components, hooks, services, types/constants, public exports and deep imports, circular dependencies, component responsibilities, test placement, Next.js server/client boundaries, and workspace ownership. Use `.references/` as supporting material. Do not prescribe one folder per component or mandatory barrels. Separate functional gaps from structural code-quality issues. FUNC-01 is audit-only.

## DS-01 scope

See the [audit](design-system-audit.md) for prioritized findings and evidence and the [implementation roadmap](design-system-plan.md) for DS-01A–F scope, dependencies and acceptance. The audit includes browser evidence limitations. NATIVE-01E concluded with the existing account Dropdown retained.
