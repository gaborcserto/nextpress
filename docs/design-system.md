# Design system

## Ownership

Admin and Public Web have separate visual systems. Admin uses Tailwind CSS, app-owned semantic CSS variables and project-owned primitives. Web uses CSS Modules, Server Components and small client islands. Public template/preset identity remains separate from page content and editorial layout.

Admin removed daisyUI and adopted no replacement component library. Native HTML and the existing primitives remain the default. Consider a library only for a demonstrated missing interaction pattern, after reviewing accessibility, CSP, localization, bundle cost and maintenance fit. Do not reintroduce a UI framework to gain styling shortcuts. The historical component comparison and its license annotations are archived in ignored `.notes/docs-archive/`; check package metadata and upstream terms before adding any dependency.

Shared React UI is limited to `packages/media-ui`: `MediaModal` wraps native `<dialog>` lifecycle and `MediaLightbox` provides the shared image viewer. Hosts supply authorized image URLs, accessible labels, translations and mappings for the package's CSS roles. Other controls and tokens remain app-owned.

## Admin components and styling

Admin components live under `apps/admin/src/ui`; feature-owned screens and workflows live under `apps/admin/src/features`. Reuse existing primitives for buttons, fields, dialogs, tabs, feedback, data lists and tooltips. Keep domain-specific state and validation in the owning feature. Avoid duplicate primitives or moving Admin UI into `packages/shared`.

The Admin interface redesign is implemented across the shell, dashboard, editorial workflows, media, menus, taxonomy, users and settings. The existing Settings TabStrip and Taxonomy navigation are retained; unifying their segmented navigation is deferred. Implementation status does not establish visual or browser acceptance; consult the roadmap for outstanding verification.

Use semantic tokens for surfaces, text, borders, accent, status and focus. Components consume roles rather than hard-coded palette values. Keep light, dark and system theme behavior, visible focus, native disabled/loading semantics and forced-colors support. Tailwind supplies layout utilities; component styles and design tokens remain owned by Admin.

## Public presets

The current Blog template contains Classic, Modern and Minimal with light and dark modes. Design prototypes are complete for Magazine, an editorial and news-oriented design, and a redesigned blog-oriented Minimal. Neither redesign is implemented in the application yet. The transition replaces Classic and Modern; the default template and behavior for settings saved under those presets remain open decisions in the [roadmap](roadmap.md#open-decisions).

## Interaction and accessibility

Target WCAG 2.2 AA. Use semantic HTML and the owning app's primitives; associate form labels and errors, name icon-only controls, preserve keyboard operation and focus return, and respect reduced motion and forced colors. Automated axe checks are useful but do not replace manual keyboard, zoom/reflow and screen-reader verification. Release claims belong to the [roadmap](roadmap.md#release-readiness).
