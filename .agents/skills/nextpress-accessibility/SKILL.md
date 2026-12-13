---
name: nextpress-accessibility
description: Implement or review accessible Admin and Public Web UI against WCAG 2.2 AA, including keyboard, focus, dialogs, forms, themes, presets, motion and localized content.
---

# Accessibility

NextPress targets WCAG 2.2 AA in Admin and Public Web, across the Classic, Modern and Minimal presets, light and dark themes, English and Hungarian, and supported responsive layouts. WAVE AIM 10/10 is an additional quality target; neither WAVE, axe nor any other automated result establishes conformance. See [Design system](../../../docs/design-system.md#interaction-and-accessibility).

Use with the owning implementation skill: [React](../nextpress-react/SKILL.md) for components, [frontend design](../frontend-design/SKILL.md) for public visual work, and [readability](../nextpress-readability/SKILL.md) for source edits. The [design system specification](../../../docs/design-system-specification.md) owns the concrete contrast, focus, target-size and interaction rules; do not restate or weaken them.

## Implementation

- Prefer semantic elements and native controls (`button`, `a`, `label`, `fieldset`, `dialog`, `details`) and the owning application's primitives. Add ARIA only when native semantics cannot express the role, state or relationship, and keep it synchronized with the actual state.
- Keep one logical `h1` per page and a heading order that matches the visual structure. Keep content inside named landmarks; preserve the skip link.
- Give every control an accessible name; icon-only controls need a descriptive label and decorative icons `aria-hidden`. Do not rely on `title` or tooltips as the only label.
- Associate labels, help and field errors with controls (`aria-describedby`, `aria-invalid`). Announce asynchronous status and errors once through an existing live region; do not create duplicate announcements. Expose busy and disabled states programmatically and keep submit controls reachable.
- Dialogs, lightboxes and drawers: move focus into the surface on open, contain it while modal, close on Escape unless an operation prevents dismissal, and return focus to the invoker or a logical surviving target. Background content must be inert while modal. Disclosures and dropdowns keep natural Tab order and restore focus after keyboard dismissal.
- Do not convey information by color alone. Check contrast for text, focus indicators and functional boundaries in each preset and theme, including hover, selected, status and inverse states.
- Respect `prefers-reduced-motion`; animation must not carry meaning. Avoid layout shift by reserving media and loading geometry.
- Provide meaningful `alt` text from content data; empty `alt` only for decorative images. Galleries and lightboxes must remain usable without JavaScript where the existing renderer supports it.
- Keep translated strings in the localization catalogs; check long Hungarian labels for wrapping and truncation. Set `lang` correctly for the page.

## Verification

Scale to the changed surface; follow the visual and browser verification policy in `AGENTS.md`.

- Automated: component tests asserting roles, names, states and focus movement; the existing `e2e/accessibility.spec.ts` axe checks where the surface is covered. ESLint's React accessibility rules are a baseline only.
- Manual, when the change affects interaction or presentation: keyboard-only traversal, focus visibility and order, Escape and focus return, 200% text resize and 320 CSS px reflow, reduced motion, and the relevant presets, themes and locales. Screen-reader (NVDA/VoiceOver), forced-colors and 400% zoom checks are required for accessibility audits and release review, not every change.
- Report which criteria and states were checked, how, and which remain unverified. Distinguish automated findings from manual observations and never claim conformance from automated results.
