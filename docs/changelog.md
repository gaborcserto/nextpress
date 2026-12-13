# Changelog

Major completed product and platform work before v1.0. Detailed commit history and verification remain in Git and ignored audit notes.

- **Editorial CMS:** Posts, Page types, taxonomy, hierarchy, menus, explicit publishing, revisions and Live Preview.
- **Media:** API-owned uploads, reference-aware lifecycle, private responsive image variants, a shared Admin/Web viewer, and integration with published content and authenticated preview (MEDIA-02A-C). Animated GIF playback is supported where explicitly rendered; rich-text and structured-block Live Preview remains static-first-frame.
- **Admin foundation:** UI-01C.0 reviewed the Admin UI foundation; UI-01C removed daisyUI and consolidated project-owned controls, tokens and tab/dialog patterns.
- **Security and persistence:** Phase 2 remediated confirmed media reference, retention and locking defects. Runtime and migration database roles remain separate.
- **Localization:** Admin and Web interfaces support English and Hungarian.
- **Release direction:** v1.0 targets Minimal and Magazine, a blog and general-purpose website, and the remaining scope in the [roadmap](roadmap.md). The next implementation task is MEDIA-02D + MEDIA-02E.
