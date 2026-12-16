# Features

This document describes behavior present in the repository. Planned work and release acceptance live in the [roadmap](roadmap.md).

## Editorial content

- Admin supports Posts and Pages with metadata, taxonomy, cover media, page hierarchy and explicit saves.
- Page types include Standard, Home, Posts and Gallery. Gallery pages are ordinary Pages with an ordered selection of up to 48 media references; removing a reference does not delete the media asset.
- Publishing supports drafts and due-time visibility. Scheduled publication is represented by a publication instant; no background release scheduler is installed.
- The revision workflow supports browsing and previewing saved versions, restoring a version as a draft, and publishing or unpublishing a version. Private autosave and recovery remain separate development/test rehearsal functionality.
- Private autosave, recovery and conflict handling are development/test-only and disabled in production.
- Menus support nested Header, Footer and Minimal Sidebar placements. Page and menu hierarchy are separate; a Page hierarchy supports up to eight levels and a menu up to five levels and 200 items.

## Media and documents

- The Media Library supports search, filtering, sorting, pagination, grid/list browsing, batch upload, metadata editing and reference-aware deletion. Virtual folders are not implemented; the roadmap describes the planned v1.0 scope.
- JPEG, PNG, still WebP/AVIF and static or animated GIF uploads are supported. Image limits are 2 MiB uploaded, 8 MiB stored, 8,192 pixels per axis, 16 million decoded pixels, 100 GIF frames and 60 seconds of GIF cycle time. The API validation remains authoritative.
- Private WebP variants are generated at 160, 320, 640, 1,280 and 1,920 pixel bounds for eligible images and delivered through authorized endpoints. Public access is rechecked against current published references; responses are uncached. Next.js image optimization is not used for protected/revocable media.
- The shared image viewer is used in Admin, public Gallery pages, content images and Live Preview. Public Gallery images remain links without JavaScript. Live Preview plays GIFs for Gallery images and covers; rich-text and structured-block GIFs show a static first frame.
- The Document Library manages PDFs stored as Media assets, with metadata, authorized downloads and reference-aware deletion. Upload validation checks type, safe filename and PDF structure with qpdf; encrypted PDFs, forms, actions, embedded files and external file references are rejected, while ordinary links are allowed. This is not malware scanning or comprehensive sanitization. Downloads are attachments rather than an in-browser viewer. See [Deployment](deployment.md#pdf-requirements).

## Public website

- The current Blog template provides Classic, Modern and Minimal presets with light and dark themes. The public website redesign is in progress: Magazine and Minimal are the two v1.0 templates, replacing Classic and Modern. Magazine is not implemented yet.
- Public routes include homepage, Posts and Pages, nested paths, taxonomy archives and lexical search. SEO metadata, sitemap and robots routes are implemented.
- Public rendering supports gallery images and responsive image variants. Safe video embeds are not implemented.
- Admin and Web interfaces have English and Hungarian catalogs. Content itself is single-language.
- The WCAG 2.2 AA target applies, but a full release audit and screen-reader verification remain outstanding. Scoped axe checks are not a conformance claim.

## Settings and users

Profile, Settings, Users and OAuth screens exist and are API-backed. Some form validation, usability, and OAuth flows remain incomplete; server-side authorization remains authoritative.
