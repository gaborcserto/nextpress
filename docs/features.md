# Features

This document describes behavior present in the repository. Planned work and release acceptance live in the [roadmap](roadmap.md).

## Editorial content

- Admin supports Posts and Pages with metadata, taxonomy, cover media, page hierarchy and explicit saves.
- Page types include Standard, Home, Posts and Gallery. Gallery pages are ordinary Pages with an ordered selection of up to 48 media references; removing a reference does not delete the media asset.
- Posts can have a publication time, but automatic background publishing is not available.
- The Posts and Pages lists support bulk Publish and Move to draft, and Add tag for Posts. Each selected item keeps its working version check, authorization and publication rules; the result reports every item as updated, unchanged or failed, with a reason. Pages that are system pages cannot be moved to draft.
- Posts and standard Pages can be duplicated from their list. A duplicate is a new draft with a unique slug ending in `-copy`, owned by the duplicating user. It copies the title, excerpt, content, tags, cover and gallery references and structured content. Revisions, publication dates, menu placement and the original author are not copied; media files are never duplicated. System pages cannot be duplicated.
- The revision workflow supports browsing and previewing saved versions, restoring a version as a draft, and publishing or unpublishing a version.
- Private autosave, recovery and conflict handling are development/test-only and disabled in production.
- Menus support nested Header, Footer and Minimal Sidebar placements. Page and menu hierarchy are separate; a Page hierarchy supports up to eight levels and a menu up to five levels and 200 items.

## Media and documents

- In the Media Library Details panel, the header and actions stay visible while the details scroll. The Edit display title action changes only the display title; the file name and URL do not change.
- The Media Library supports search, filtering, sorting, pagination, grid/list browsing, batch upload, page-wide file drops, and metadata editing for an editorial title, alternative text, caption and description. List view includes file type, size, image dimensions and creation date. Database-backed virtual folders support nesting, navigation, rename/reparent, empty-only deletion, bulk asset moves and folder-targeted uploads. The Media Picker reuses the same browser and retains selections across folders and grid/list changes. Search is scoped to the current folder; existing assets remain at root after migration.
- Editors can review up to 100 matching current Post and Page references by cover, gallery, rich content or structured content, with links and publication status. Older drafts and revisions remain protected by the existing server-side reference check even when they are not current links in this list. Asset deletion never removes a reference from content.
- JPEG, PNG, still WebP/AVIF and static or animated GIF uploads are supported. Image limits are 2 MiB uploaded, 8 MiB stored, 8,192 pixels per axis, 16 million decoded pixels, 100 GIF frames and 60 seconds of GIF cycle time. The API validation remains authoritative.
- Private WebP variants are generated at 160, 320, 640, 1,280 and 1,920 pixel bounds for eligible images and delivered through authorized endpoints. Public access is rechecked against current published references; responses are uncached. Next.js image optimization is not used for protected/revocable media.
- Gallery Pages use the existing Page workflow to select, order and remove explicit media references; removing an image only removes that reference. The shared image viewer is used in Admin, public Gallery pages, content images and Live Preview. Public Gallery images remain links without JavaScript. Live Preview plays GIFs for Gallery images and covers; rich-text and structured-block GIFs show a static first frame.
- The Document Library manages PDFs stored as Media assets, with metadata, authorized downloads and reference-aware deletion. Upload validation checks type, safe filename and PDF structure with qpdf; encrypted PDFs, forms, actions, embedded files and external file references are rejected, while ordinary links are allowed. This is not malware scanning or comprehensive sanitization. Downloads are attachments rather than an in-browser viewer. See [Deployment](deployment.md#pdf-requirements).

## Public website

- Two templates are available in Admin under Settings, Appearance: **Minimal** (the default; blog and reading-first, with a sans-serif interface and serif prose) and **Magazine** (editorial, with a centred masthead, serif headlines and a newspaper-style home). Each template keeps its own settings, so switching templates does not change the other template.
- Per-template settings: accent colour from a curated palette (Minimal: burnt orange, teal, plum, forest; Magazine: steel blue, crimson, green, gold), light, dark or system colour mode, featured carousel visibility, sidebar visibility, and Magazine featured layout (lead, balanced or briefs). Restore template defaults resets only the selected template.
- Public page types: homepage (featured carousel, featured story and latest list), all posts with pagination or load-more, post article, standard page, gallery page, category archive, tag archive, search with results, empty results and pagination, and not-found and error pages.
- Gallery pages render their formatted text and one masonry gallery block with natural image proportions, captions and the shared lightbox, which supports keyboard and touch navigation. Multiple gallery blocks are not supported.
- Search lives in the header: a full-width panel opens below the sticky header on every screen size. The language switch and the theme toggle sit with it; on phones the navigation opens from a menu button.
- Status pages: a not-found page renders inside the active template's shell when site settings load, and as template-independent content otherwise. Route and search loading show template-specific placeholders. Unexpected failures show a recoverable error page with retry and home links, styled by the active template's tokens.
- Rendering supports responsive image variants, light and dark themes, forced-colors mode, reduced motion, and search engine metadata. Safe video embeds are not implemented.
- Live Preview shows the chosen template with the author and taxonomy names that the published article shows. Private draft previews show the tags selected in the editor but not the author.
- Admin and Web interfaces have English and Hungarian catalogs. Content itself is single-language.
- Not yet available: public author archives, uploaded site logos (the site name is the wordmark), manually curated featured content (the homepage features the newest posts), and multiple gallery blocks per page. These are deferred enhancements, not defects.
- The WCAG 2.2 AA target applies, but a full release audit and screen-reader verification remain outstanding. Scoped automated checks are not a conformance claim.

## Settings and users

Profile, Settings, Users and OAuth screens exist and are API-backed. Some form validation, usability, and OAuth flows remain incomplete; server-side authorization remains authoritative.
