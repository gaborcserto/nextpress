# ADR-009: Shared media UI primitives

- Status: Accepted; the lightbox is extended by [ADR-010](010-image-viewer-and-thumbnail-contract.md)
- Date: 2026-12-13

## Context

MEDIA-02B needs the same accessible lightbox in Admin and Public Web, and
MEDIA-02C integrates it into both. The UI-01A assessment found that Admin's
native modal dialogs (`ConfirmDialog`, `MediaDialog`) carry Admin translations,
styles and feature semantics, so Web cannot import them, and that Web has no
dialog of its own. [ADR-006](006-design-system-foundations.md) keeps each
application's visual identity and rejects a universal UI package until repeated
identical consumers justify one. `packages/shared` is deliberately
framework-neutral; its lint configuration rejects React imports.

## Decision

Add `packages/media-ui` (`@nextpress/media-ui`), limited to media overlay
behavior with two real consumers:

- `MediaModal` wraps native `<dialog>.showModal()` with a controlled lifecycle,
  scroll lock, focus return and close-request handling. Admin `MediaDialog`
  uses it for Media details, the media picker and the editor's media dialogs.
- `MediaLightbox` is the presentation shell MEDIA-02B builds on: localized
  close control, media stage and caption.

The package exports TypeScript source through explicit client entry points,
compiled by each Next.js app like `@nextpress/shared`, with React as a peer
dependency. It holds no strings and no data access. Hosts supply labels from
their catalogs and map a small set of `--media-overlay-*` CSS roles to their own
tokens. Admin maps them once; Web maps them in the Blog preset scope so Classic,
Modern and Minimal follow their light and dark values. Package internals use a
CSS module, so no global class names are introduced.

## Alternatives

- **App-local implementations:** each app would repeat the same modal,
  scroll-lock and focus-return behavior and could drift on accessibility fixes.
- **Add React components to `packages/shared`:** would break its
  framework-neutral contract used by the API and database package.
- **General-purpose UI package:** would couple unrelated Admin and Web controls
  and their release priorities (ADR-006).
- **Third-party lightbox or dialog dependency:** native `<dialog>` already
  provides top-layer, inertness and focus containment in supported browsers;
  no evidenced gap justifies the dependency.
- **Movie Explorer's lightbox portal:** its manual sibling inertness and
  overflow toggling duplicate native modal behavior. It remains a test-scenario
  reference only.

## Consequences

- Admin and Web share one accessibility-relevant implementation while keeping
  their own styling and copy. New overlay roles need a mapping in both hosts.
- The package is an additional workspace: the changed-file selectors and CI
  filter include `packages/media-ui`, and it runs its own lint, typecheck and
  tests. Web adds the dependency when MEDIA-02B introduces its first consumer.
- Content is mounted only while open. Consumers that need state to survive
  closing must keep it outside the dialog.
- Gallery navigation, thumbnails, loading and error feedback, gestures, zoom
  and fullscreen remain outside this decision and belong to MEDIA-02B or later.
