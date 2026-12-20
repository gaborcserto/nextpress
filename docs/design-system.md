# Design system

## Ownership

Admin and Public Web have separate visual systems. Admin uses Tailwind CSS, app-owned semantic CSS variables and project-owned primitives. Web uses CSS Modules, Server Components and small client islands. Public template/preset identity remains separate from page content and editorial layout.

Admin removed daisyUI and adopted no replacement component library. Native HTML and the existing primitives remain the default. Consider a library only for a demonstrated missing interaction pattern, after reviewing accessibility, CSP, localization, bundle cost and maintenance fit. Do not reintroduce a UI framework to gain styling shortcuts. The historical component comparison and its license annotations are archived in ignored `.notes/docs-archive/`; check package metadata and upstream terms before adding any dependency.

Shared React UI is limited to `packages/media-ui`: `MediaModal` wraps native `<dialog>` lifecycle and `MediaLightbox` provides the shared image viewer. Hosts supply authorized image URLs, accessible labels, translations and mappings for the package's CSS roles. Other controls and tokens remain app-owned.

## Admin components and styling

Admin components live under `apps/admin/src/ui`; feature-owned screens and workflows live under `apps/admin/src/features`. Reuse existing primitives for buttons, fields, dialogs, tabs, feedback, data lists and tooltips. Keep domain-specific state and validation in the owning feature. Avoid duplicate primitives or moving Admin UI into `packages/shared`.

The Admin interface redesign is implemented across the shell, dashboard, editorial workflows, media, menus, taxonomy, users and settings. The existing Settings TabStrip and Taxonomy navigation are retained; unifying their segmented navigation is deferred. Implementation status does not establish visual or browser acceptance; consult the roadmap for outstanding verification.

Use semantic tokens for surfaces, text, borders, accent, status and focus. Components consume roles rather than hard-coded palette values. Keep light, dark and system theme behavior, visible focus, native disabled/loading semantics and forced-colors support. Tailwind supplies layout utilities; component styles and design tokens remain owned by Admin.

The Admin shell has one global sticky header with two rows. The first row holds breadcrumbs, command search, language, theme and the account menu. The second row, shown only when a page has actions or status, holds page-level counters and actions, right-aligned, with editor status on the left. `AdminPageLayout` passes its `status` and `actions` props into that second row, so the title and description stay in the page content below the complete header. Both rows stick together, gain the elevated surface when scrolled, and keep natural button widths at tablet and desktop widths. Only viewports below 40rem (640px) stack the status above the actions, and a lone action spans the row. Pages should use these props rather than adding their own header rows or breakpoints.

## Public templates

Public templates are independent presentations of shared behavior. Each template owns its layout, header and footer, homepage sections, cards, article and archive typography, responsive rules and tokens:

- `apps/web/src/templates/minimal/` and `apps/web/src/templates/magazine/` each provide a `*.tokens.css` file with semantic roles (`--color-page`, `--color-text`, `--color-surface-muted`, `--accent`, `--accent-text`, `--on-accent`, `--font-display`, `--font-prose`) for light, dark and system colour modes.
- Shared components in `apps/web/src/components` supply behavior and class-free semantic markup: the featured carousel, site navigation, header search, post cover, archive pagination and gallery. Templates style them through data attributes and descendant selectors.
- Accent palettes are curated in `packages/shared/src/appearance.ts`. Every accent pair meets WCAG AA contrast for text in light and dark modes; `template-tokens.test.ts` checks the text roles.

Visual rules shared by both templates:

- Headers are one row on phones (wordmark, search, language, theme and menu), and the search opens as a full-width panel below the sticky header. Controls keep 44 px touch targets; the wordmark shrinks before the row overflows.
- Gallery pages use CSS columns for masonry: three columns, two at 50 rem and below, with natural image proportions.
- Motion follows `prefers-reduced-motion`: carousel and panel transitions stop.
- Forced-colors mode: backgrounds are removed by the browser, so the carousel markers, arrows and current navigation item use system colors that remain visible.
- Developers customize a template by editing its `*.tokens.css` (surfaces, text, accent roles) and its CSS modules. Accent palettes are defined once in `packages/shared/src/appearance.ts`, because Admin validates them; each palette pair is contrast-tested.

Typography uses the exact Google Fonts families named in the references, self-hosted through `next/font/google` in `apps/web/src/app/public-fonts.ts`. Minimal uses Inter and Source Serif 4. Magazine uses Archivo for interface and labels (with the 72% label width from V35), Bricolage Grotesque for story and page titles, and Newsreader for summaries, leads and article text. Every family includes Latin and Latin Extended, so Hungarian ő and ű render from the local files. The root layout exposes only the active template's font variables, and a face is downloaded only when text uses it, so the public site makes no runtime request to Google. Admin typography is separate and unchanged.

The final design references are `minimal-v40.html` and `magazine-v35.html` in the local `.references/design-frontend/` folder; they supersede earlier versions.

Minimal is sans-serif with serif prose, a warm surface, restrained corners and a sidebar. Its header trails the navigation after the wordmark, and its footer is one quiet line. An article opens as a reader on its own route, matching the V40 composition: a panel with the details (publication date, reading time from the text, category) and the contents from the article headings beside the text, a close control in the top-right corner, and previous and next stories at the end. Previous and next are the true neighbours across the whole published collection, from a dedicated public endpoint (`/api/public/posts/{slug}/adjacent`) that returns only slug and title. Contents anchors are generated from second- and third-level headings and offset for the sticky header. The reader records the listing it was opened from (href and scroll position) while a listing is shown; articles never overwrite it, so previous and next keep the original entry. The close control returns to that listing at its scroll position; a direct link, or a session without a recorded listing, closes to the story list. While the reader is open, the header keeps the originating item active (Posts when there is no origin). Direct links, refresh, back and forward, metadata and canonical URLs are unchanged, and the entrance and exit motion stops under reduced motion. The author appears as a name only, because no biography or avatar is stored.

Minimal cards follow the reference: the category is a marker above the headline, and the date and reading time close the card (tags and bylines stay on the article page). The carousel uses the reference arrows, a sliding marker and a visible position counter; a slide clamps long summaries. The archive reads in a centred 850px column with a kicker label (Category or Tag), the bare name, and the story count when it is known exactly. The sidebar lists the About name, the categories of the loaded stories and compact bordered tags.

Magazine has a permanent single-row desktop masthead: wordmark left, centred navigation with an accent tab for the current page, and search and visitor controls right. The header height does not change when scrolling. On desktop the search field opens in the navigation column of the same row while the navigation fades out, as in V35. On phones and tablets the search opens as a row inside the header, as in the V35 reference: the visitor opens it deliberately, the header grows once to show the field, and it closes on Escape or outside tap. Magazine uses bold Bricolage titles, Newsreader summaries and text, Archivo interface labels at 72% width, and a dark footer. Its article keeps conventional navigation. Both use the 5 px surface radius from their reference files; Magazine's carousel controls are square.

Deferred editorial features (configurable category sections, announcement bar, story labels and a curated headlines ticker) are not implemented, so the references' sections for them are intentionally absent.

## Interaction and accessibility

Target WCAG 2.2 AA. Use semantic HTML and the owning app's primitives; associate form labels and errors, name icon-only controls, preserve keyboard operation and focus return, and respect reduced motion and forced colors. Automated axe checks are useful but do not replace manual keyboard, zoom/reflow and screen-reader verification. Release claims belong to the [roadmap](roadmap.md#release-readiness).
