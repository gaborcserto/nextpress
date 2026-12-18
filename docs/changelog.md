# Changelog

Major completed product and platform work before v1.0. Detailed commit history and verification remain in Git and ignored audit notes.

- **Editorial CMS:** Posts, Page types, taxonomy, hierarchy, menus, explicit publishing, revisions and Live Preview.
- **Media:** API-owned uploads, reference-aware lifecycle, private responsive image variants, a shared Admin/Web viewer, and integration with published content and authenticated preview. Animated GIF playback is supported where explicitly rendered; rich-text and structured-block Live Preview remains static-first-frame.
- **Admin foundation:** The Admin UI foundation was reviewed, daisyUI was removed, and project-owned controls, tokens and tab/dialog patterns were consolidated.
- **Admin redesign implementation:** Dashboard, editorial lists and editors, media library, menus, taxonomy, users, settings and shared Admin controls received the redesigned layouts and interactions, with English and Hungarian strings and expanded unit and browser acceptance coverage. Implementation is complete; visual and browser acceptance remains subject to the verification record and release readiness. Settings segmented navigation unification is deferred; the current Settings TabStrip and Taxonomy navigation remain.
- **Security and persistence:** Phase 2 remediated confirmed media reference, retention and locking defects. Runtime and migration database roles remain separate.
- **Localization:** Admin and Web interfaces support English and Hungarian.
- **Release direction:** v1.0 targets the Magazine and Minimal templates, replacing Classic and Modern, for a blog and general-purpose website. Remaining work is listed in the [roadmap](roadmap.md).
