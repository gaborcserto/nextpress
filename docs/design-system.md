# Design system

## Ownership

Admin and Public Web have separate visual systems. Admin uses Tailwind CSS, app-owned semantic CSS variables and project-owned primitives. Web uses CSS Modules, Server Components and small client islands. Public template/preset identity remains separate from page content and editorial layout.

Admin removed daisyUI and adopted no replacement component library. Native HTML and the existing primitives remain the default. Consider a library only for a demonstrated missing interaction pattern, after reviewing accessibility, CSP, localization, bundle cost and maintenance fit. Do not reintroduce a UI framework to gain styling shortcuts. The historical component comparison and its license annotations are archived in ignored `.notes/docs-archive/`; check package metadata and upstream terms before adding any dependency.

Shared React UI is limited to `packages/media-ui`: `MediaModal` wraps native `<dialog>` lifecycle and `MediaLightbox` provides the shared image viewer. Hosts supply authorized image URLs, accessible labels, translations and mappings for the package's CSS roles. Other controls and tokens remain app-owned.

## Admin components and styling

Admin components live under `apps/admin/src/ui`; feature-owned screens and workflows live under `apps/admin/src/features`. Reuse existing primitives for buttons, fields, dialogs, tabs, feedback, data lists and tooltips. Keep domain-specific state and validation in the owning feature. Avoid duplicate primitives or moving Admin UI into `packages/shared`.

The Admin interface redesign is implemented across the shell, dashboard, editorial workflows, media, menus, taxonomy, users and settings. The existing Settings TabStrip and Taxonomy navigation are retained; unifying their segmented navigation is deferred. Implementation status does not establish visual or browser acceptance; consult the roadmap for outstanding verification.

Use semantic tokens for surfaces, text, borders, accent, status and focus. Components consume roles rather than hard-coded palette values. Keep light, dark and system theme behavior, visible focus, native disabled/loading semantics and forced-colors support. Tailwind supplies layout utilities; component styles and design tokens remain owned by Admin.

The shared Admin page header (`AdminPageLayout`) places the title and description first, with counters, status and actions in one actions group. Title and actions share a row whenever both fit; the header wraps by content fit, with the actions group right-aligned on the next row. Primary actions keep their natural width at tablet and desktop widths. Only viewports below 40rem (640px) stretch the actions group and primary action across the header, and that rule is viewport-based so content width alone never triggers it. Pages should pass their counters and buttons through the `actions` prop instead of adding their own header rows or breakpoints. CSS cannot see whether the actions group has wrapped, so `AdminHeaderActions` observes the title and the group with a `ResizeObserver` and sets `data-wrapped` on the group. Only the compact second-row layout reads that flag.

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

Minimal is sans-serif with serif prose, a warm surface, restrained corners and a sidebar. Magazine uses a centred masthead, bold serif article headings, serif descriptions and body text, sans-serif navigation and metadata, and a dark footer. Both use the 5 px surface radius from their reference files; Magazine's carousel controls are square.

## Interaction and accessibility

Target WCAG 2.2 AA. Use semantic HTML and the owning app's primitives; associate form labels and errors, name icon-only controls, preserve keyboard operation and focus return, and respect reduced motion and forced colors. Automated axe checks are useful but do not replace manual keyboard, zoom/reflow and screen-reader verification. Release claims belong to the [roadmap](roadmap.md#release-readiness).
