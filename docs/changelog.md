# Development milestones

A concise milestone history, not a commit log. Commits are listed where verified. Status and remaining work are in the [roadmap](roadmap.md); decisions are indexed in [decisions](decisions/README.md).

MEDIA-02C is complete: Admin thumbnails and preview controls reuse existing
components; public content uses projected image variants; and preview galleries
use the shared viewer through the authenticated preview channel. Guarded browser checks exercised
gallery and preview navigation in Chromium, Firefox and WebKit. A diagnostic
run associated a React destination-stream error with an aborted response, but
did not identify the request. A later instrumented media run did not reproduce
the abort. No user-facing failure was observed in the passing runs; the cause
remains unconfirmed. Disabled private-draft 503 responses use the existing
editor fallback.

## Foundation and quality

| Milestone        | Outcome                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC-01A          | Added security request logging and correlation support.                                                                                                |
| QUAL-01B         | Completed documented code-quality and correctness improvements.                                                                                        |
| ENV-01 / ENV-01B | Consolidated development configuration and API-owned database URL resolution.                                                                          |
| README-01        | Reduced the root README to project introduction, architecture, verified Quick Start, and workspace guide links.                                        |
| DOC-01           | Established tracked product, implementation, architecture, workflow, deployment, roadmap, and decision documentation.                                  |
| TEST-01, TEST-02 | Stabilized private-draft boundary tests, improved isolation, and audited test quality and reliability.                                                 |
| CI-01, CI-OPT-01 | Reduced CI time with affected-workspace selection and Turbo caching (`ee63f3a`).                                                                       |
| NATIVE-01        | Audited native capabilities; converted Web styles to CSS Modules and simplified ESLint ownership (`cc11e90` to `7d48495`).                             |
| STR-01.1–8       | Reorganized monorepo structure, runtime boundaries and test architecture; accepted at `567d63c`.                                                       |
| ENG-01           | Consolidated agent instructions and skills, strengthened agent-resource and focused-test gates, and reconciled the audit and roadmap (`693b0c1`).      |
| DOC-02           | Reconciled current state, roadmap and release criteria for v1.0.                                                                                       |
| UI-01C.0         | Reviewed the UI foundation; narrowed daisyUI to rendered Admin components and recorded the component library policy (ADR-011).                         |
| UI-01C           | Removed daisyUI from Admin and moved controls to project-owned styles. Shared tabs and form dialogs, and added keyboard navigation to tag suggestions. |

## Product

| Milestone           | Outcome                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| FUNC-02A, FUNC-02B  | Page types (Standard, Home, Posts, Gallery) and server-side Admin content discovery.                                                         |
| FUNC-03, FUNC-03.1  | Media Library and editorial image workflows; WebP, AVIF and animated GIF support (`29613e9`).                                                |
| FUNC-03.2           | PDF Document Library and picker (`c172459`).                                                                                                 |
| FUNC-04             | Page hierarchy and database-managed menus (`9fe8d78`).                                                                                       |
| TIME-01             | Site timezone and publication-instant handling (`4983f0d`).                                                                                  |
| FUNC-05A, FUNC-05B  | Guarded private drafts, autosave and recovery; Live Preview aligned with public rendering; API-backed editorial dashboard.                   |
| DS-01               | Admin and Public Web design system, Admin redesign and refined Classic, Modern and Minimal presets (`f06c1b2` to `361b772`).                 |
| I18N-01             | English and Hungarian localization of Admin and Web with typed foundations and error contracts (`ed523a3`, `ea268c8`, `f49d448`, `c3071df`). |
| MEDIA-02A           | Private image variant generation, delivery, preview and bounded backfill (`4f5210b`).                                                        |
| Phase 2 remediation | Media reference, retention and locking fixes and confirmed security findings (`822b8d7`).                                                    |
| UI-01B, MEDIA-02B   | Shared `@nextpress/media-ui` modal and image viewer in Admin and Web; thumbnail contract (MED-C03) closed (`05a6804`).                       |
