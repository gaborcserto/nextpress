# ADR-008: Accessibility target

- Status: Accepted
- Date: 2026-12-12

## Context

The first release must be usable by keyboard, screen-reader and low-vision users in both the Admin and the Public Web. Existing work provides semantic primitives, a skip link, reduced-motion styles, focus rules in the [design system specification](../design-system-specification.md) and scoped axe checks in `e2e/accessibility.spec.ts`. No complete WCAG audit is recorded, and no WAVE report exists in the repository's evidence.

## Decision

- WCAG 2.2 level AA is the conformance target for Admin and Public Web, covering the supported public presets (for v1.0, Minimal and Magazine; Classic and Modern while they remain selectable), light and dark themes, English and Hungarian, and the supported responsive layouts.
- WAVE AIM 10/10 is an additional quality target, used as a supplementary signal. It does not demonstrate conformance.
- Conformance claims require both automated checks and manual verification: keyboard and focus behavior, zoom and reflow, reduced motion, forced colors and screen readers (NVDA and VoiceOver) on representative journeys.
- Routine UI work uses the [accessibility skill](../../.agents/skills/nextpress-accessibility/SKILL.md) with checks proportionate to the change; the full matrix belongs to the release accessibility review.

## Alternatives

- **Automated scores as the acceptance criterion:** fast and repeatable, but cannot evaluate focus order, meaningful names, announcements or many success criteria. Kept as supporting evidence only.
- **WCAG 2.1 AA:** WCAG 2.2 adds focus visibility, target size and authentication criteria that are relevant to the editorial Admin; 2.2 is backwards compatible with 2.1.

## Consequences

- Accessibility is an acceptance input for every UI milestone, not a closing audit only.
- A release accessibility review is required before the first public release; until it passes, the product makes no conformance claim.
- Preset and theme combinations multiply the verification matrix; the release review samples representative pages per combination instead of every page.
