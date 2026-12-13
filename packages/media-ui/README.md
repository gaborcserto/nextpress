# @nextpress/media-ui

Focused media overlay primitives shared by Admin and Public Web. This is not a
general UI package: buttons, forms, menus and other controls stay app-owned.
See [Design system](../../docs/design-system.md#ownership) for package
ownership and [Architecture](../../docs/architecture.md#media-and-files) for
the viewer contract and media delivery boundaries.

## Entry points

Both are Client Components; import them only inside a client island.

- `@nextpress/media-ui/media-modal` — `MediaModal`: controlled native modal
  `<dialog>` behavior without visual styling.
- `@nextpress/media-ui/media-lightbox` — `MediaLightbox`: full-viewport image
  viewer built on `MediaModal`.

## MediaModal

`MediaModal` uses `HTMLDialogElement.showModal()` for the top layer, background
inertness and focus containment, and adds:

- controlled `open`/`onClose`, with content mounted only while open (closed
  server markup is an empty `<dialog>` and no media is requested early);
- exactly one accessible name source (`aria-label` or `aria-labelledby`) and an
  optional `aria-describedby`;
- optional `initialFocusRef`, otherwise the browser's dialog focusing steps;
- Escape dismissal through `cancel`, with `dismissible={false}` keeping the
  dialog open during operations that must not be interrupted, and resync when
  the browser closes a modal without a cancelable `cancel` event;
- nesting: only the dialog that received `cancel` or `close` reacts, although
  React propagates those events through the component tree;
- document scroll lock that reserves the scrollbar gutter only when one was
  present, restored in reverse order for nested modals;
- focus return to the opener, including when the dialog unmounts while open.

## MediaLightbox

```tsx
<MediaLightbox
  open={index !== null}
  onClose={() => setIndex(null)}
  label={text("viewer")}
  labels={labels}
  images={images}
  index={index ?? 0}
  onIndexChange={setIndex}
  thumbnails
/>
```

Each image has a stable `id`, an authorized `src`, optional `srcSet`,
`previewSrc`, intrinsic `width`/`height`, `alt`, `title` and `caption`. The host
owns the active index; out-of-range values are clamped, so a shrinking
collection is safe, and an empty one shows only the close control.

For host-loaded private media, `src: null` represents a pending image and
`unavailable` displays the error state. The optional `onRetry(index)` callback
lets the host request fresh authorized bytes when the user retries.

- **Presentation:** the image keeps its aspect ratio and fits the viewport and
  safe areas. Its box is reserved from the intrinsic size before loading and
  never exceeds it, so small images are not enlarged. Titles and captions wrap
  and scroll within a bounded area.
- **Loading:** `previewSrc` stays visible until the display image loads, with a
  localized loading message. Failures show a localized alert with a retry;
  other images stay reachable. Events from a superseded image or source are
  ignored. Only the current display image and the visible thumbnails load.
- **Navigation:** with two or more images, side controls, a localized counter
  in a polite live region, circular previous/next, arrow keys handled on the
  viewer (not the document, and not with modifiers or in editable fields) and
  one-finger horizontal swipes. Navigation never moves focus; if a focused
  control disappears, focus moves to the viewer itself.
- **Thumbnails:** with `thumbnails`, a strip of buttons marked with
  `aria-current` and a show/hide control (`aria-expanded`). The active
  thumbnail is scrolled into the strip. Visibility resets on reopening.
- **Motion:** an entrance fade and the image fade-in only when
  `prefers-reduced-motion` allows motion; controls tint on pointer hover without
  movement.

Hosts own media fetching, authorization, variant selection (use
`imageViewerSources` from `@nextpress/shared/media`), routing, labels and which
surfaces open the viewer. Never pass a public URL for protected media.

## Localization

The package contains no user-facing strings. Hosts pass the dialog `label` and
`MediaLightboxLabels` (`close`, `previous`, `next`, `loading`, `error`,
`retry`, `thumbnails` and a `counter(position, total)` sentence) from their own
catalogs, formatting numbers for the locale.

## Styling roles

Hosts map these custom properties to their own tokens; fallbacks are system
colors so an unmapped host stays legible, including in forced-colors mode.
Admin maps them in `apps/admin/src/ui/theme/tokens.css`; Web maps them for every
preset and color mode in `apps/web/src/templates/blog/presets.css`.

| Property                             | Purpose                                    |
| ------------------------------------ | ------------------------------------------ |
| `--media-overlay-background`         | Viewer and backdrop background             |
| `--media-overlay-text`               | Caption, counter and active thumbnail mark |
| `--media-overlay-control-background` | Control, status and thumbnail surface      |
| `--media-overlay-control-text`       | Control icon and status text color         |
| `--media-overlay-control-border`     | Control boundary                           |
| `--media-overlay-focus-ring`         | Focus indicator color                      |
| `--media-overlay-focus-width`        | Focus indicator width                      |
| `--media-overlay-control-size`       | Minimum control target (2.75rem)           |
| `--media-overlay-duration`           | Fades when motion is allowed               |

Use `className` for additional host styling.

## Verification

`npm --workspace @nextpress/media-ui test` runs the jsdom component tests.
jsdom lacks the dialog API, so the test setup only toggles `open`; top-layer
inertness, native focus and image delivery are covered in Chromium by the
media E2E cases.
