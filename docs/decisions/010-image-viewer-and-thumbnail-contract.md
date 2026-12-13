# ADR-010: Shared image viewer and thumbnail consumer contract

- Status: Accepted
- Date: 2026-12-13

## Context

MEDIA-02B turns the UI-01B lightbox shell ([ADR-009](009-shared-media-ui-primitives.md))
into an image viewer for Admin and Public Web, and must close MED-C03 before
MEDIA-02C integrates thumbnails and the viewer into content.

MED-C03: for a thumbnail-sized image the variant pipeline skips the redundant
`thumbnail` derivative, and the API's `thumbnail` path answers with the
bounded canonical bytes in their stored format
([ADR-002](002-media-storage-and-delivery.md)). Admin preview accepts those
formats, but the Public Web proxy at `/media/{id}/variants/{preset}` accepted
only `image/webp` and returned 503 for a PNG or JPEG. Descriptors never
advertise that fallback, and consumers had no shared rule for choosing among
the completed derivatives.

## Decision

**Thumbnail and variant contract.** Descriptors keep listing only completed
WebP derivatives of the current source. Consumers choose from them with
`selectImageVariant` and `imageViewerSources` in `@nextpress/shared/media` and
fall back to the canonical image when no derivative covers the request. Hosts
address derivatives beneath their own authorized canonical path:
`/api/media/{id}` in Admin and `/media/{id}` in Public Web. The direct
`thumbnail` path keeps the API's bounded canonical fallback, and the Web proxy
now forwards a supported image type for `thumbnail` only. Every other preset
remains WebP-only. `nosniff`, `no-store`, the forwarded length, authorization
and publication checks are unchanged.

GIF derivatives are static first frames, so a consumer that offers GIF
playback keeps the canonical GIF. Live Preview draws thumbnails, and since
MEDIA-02A it had drawn a GIF's static thumbnail without offering playback.
Its media request now marks a known GIF (the Gallery `gif` flag or a cover's
GIF type), and Admin loads that one original through `/api/media/{id}` under
the same session, allowlist and byte limit.

**Viewer.** `MediaLightbox` takes a list of images with a controlled active
index and renders each `img` itself, so one implementation owns the loading
lifecycle:

- The authorized preview stays visible until the display image loads, in a box
  reserved from the intrinsic size that never enlarges small images.
- Load and error events are keyed by image and source, so a superseded image
  cannot settle the current one. The viewer does not rely on clearing `src` to
  cancel requests.
- Failures show a localized alert with a retry; navigation continues.
- Navigation is circular, through side controls, arrow keys handled on the
  viewer element (never on `document`, and ignored with modifiers or in
  editable fields), and touch swipes. Swipes use the Movie Explorer thresholds
  with `touch-action: pan-y`, so vertical movement stays native scrolling.
- The counter is a localized sentence in a polite live region. Loading is not
  announced, to avoid an announcement per navigation.
- An optional thumbnail strip is enabled by the host and collapsible by the
  user, without persistence.

**Hosts at MEDIA-02B.** Admin opens the viewer from the Gallery field and from Media
details, using the authenticated same-origin `/api/media` forwarding. Public
Web enhances published Gallery pages: each still image is a link to its public
original, so the gallery works without JavaScript, and the link opens the
viewer after hydration. Live Preview keeps its authorized byte loader and does
not offer the viewer. GIFs keep their on-demand playback and are not in the
viewer, which would otherwise start them automatically.

MEDIA-02C adds viewer entry points for meaningful content
images and article covers. Live Preview requests viewer bytes on demand through
its authenticated, snapshot-allowlisted channel and uses temporary blob URLs.
Preview galleries use the same viewer for navigation and load images through
that channel. Cover, gallery and referenced content descriptors provide
responsive public image candidates. Failed derivatives fall back through the
authorized delivery path, including errors observed before hydration.

**Nested dialogs.** React propagates a dialog's `cancel` and `close` events
through the component tree even though the native events do not bubble.
`MediaModal` now handles only events from its own dialog, so Escape in the
viewer above Media details closes only the viewer.

## Alternatives

- **Remove the API thumbnail fallback:** Admin preview requests the thumbnail
  path and relies on it for small images.
- **Advertise the fallback as a descriptor:** descriptors would no longer mean
  "completed derivative", and consumers would need format-specific handling.
- **Generate WebP thumbnails for small images:** requires a pipeline change and
  regenerating existing media, outside this milestone.
- **Keep the children-based shell:** each host would reimplement loading,
  preview and stale-event handling.
- **Movie Explorer's document listeners, portal and manual focus trap:**
  native `<dialog>` already provides containment; document-wide arrow keys
  would steal input from other controls (see ADR-009).

## Consequences

- Admin and Public Web share the viewer, its keyboard, touch and loading
  behavior, and the variant selection policy. Each host owns URLs,
  authorization, labels and which surfaces open the viewer.
- MED-C03 is closed for the delivery path; tests cover PNG, JPEG and WebP at
  the Web proxy, the anonymous fallback and its revocation at the API, and the
  assembled path in the media E2E suite.
- Rich-text images and structured image blocks carry no GIF flag in the
  preview snapshot, so such a GIF still previews as its static first frame
  without playback. Published pages do not use the
  preview loader.
- MEDIA-02C integrated thumbnails, responsive variants and the viewer
  into post content, covers and Live Preview. Neighbor preloading,
  right-to-left arrow mapping, zoom and fullscreen are not implemented.
