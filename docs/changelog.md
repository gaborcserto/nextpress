# Changelog

Major completed product and platform work before v1.0. Detailed commit history and verification remain in Git and ignored audit notes.

- **Editorial CMS:** Posts, Page types, taxonomy, hierarchy, menus, explicit publishing, revisions and Live Preview.
- **Media:** API-owned uploads, reference-aware lifecycle, private responsive image variants, a shared Admin/Web viewer, and integration with published content and authenticated preview. Animated GIF playback is supported where explicitly rendered; rich-text and structured-block Live Preview remains static-first-frame.
- **Admin foundation:** The Admin UI foundation was reviewed, daisyUI was removed, and project-owned controls, tokens and tab/dialog patterns were consolidated.
- **Admin redesign implementation:** Dashboard, editorial lists and editors, media library, menus, taxonomy, users, settings and shared Admin controls received the redesigned layouts and interactions, with English and Hungarian strings and expanded unit and browser acceptance coverage. Implementation is complete; visual and browser acceptance remains subject to the verification record and release readiness. Settings segmented navigation unification is deferred; the current Settings TabStrip and Taxonomy navigation remain.
- **Security and persistence:** Phase 2 remediated confirmed media reference, retention and locking defects. Runtime and migration database roles remain separate.
- **Localization:** Admin and Web interfaces support English and Hungarian.
- **Public website templates:** The public website now renders two templates, Minimal (the default) and Magazine, from the approved reference designs. Each owns its shell, homepage, article, archive, search and tokens; shared behavior covers the featured carousel, site navigation, header search, archives, galleries and the shared lightbox. Admin Appearance keeps settings per template: accent from curated AA-tested palettes, colour mode, carousel, sidebar, Magazine featured layout, and restore defaults.
- **Template settings migration:** `SiteSettings.stylePreset` is removed and `templateSettings` is added. Legacy blog settings migrate to Minimal, keeping the sidebar behavior of the former Minimal preset. Classic, Modern and the blog template are retired.
- **Preview consistency:** Live Preview and saved-revision previews show the author and taxonomy names that the published article shows.
- **Status pages and fallbacks:** Not-found pages render in the active template's shell when site settings load, and as Base content otherwise. Search loading uses template-specific placeholders. Private-draft previews show the author's display name, not the owner identifier.
- **Verification tooling:** The E2E runner runs each spec file in its own process so that per-user mutation budgets do not leak between files, keeps per-file output under the ignored `.notes/e2e-results`, and uses a per-test process for the media library file.
- **Release direction:** v1.0 targets the Magazine and Minimal templates, replacing Classic and Modern, for a blog and general-purpose website. Remaining work is listed in the [roadmap](roadmap.md).
