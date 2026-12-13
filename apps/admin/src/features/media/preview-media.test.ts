import { afterEach, expect, it, vi } from "vitest";

import { loadPreviewMedia } from "./preview-media";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("requests the authorized thumbnail route without caching or credentials in its URL", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(new Uint8Array([82, 73, 70, 70]), {
      headers: { "Content-Type": "image/webp" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);

  const bytes = await loadPreviewMedia(
    "media-id",
    new AbortController().signal,
  );

  expect(bytes).toEqual(new Uint8Array([82, 73, 70, 70]).buffer);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/media/media-id/variants/thumbnail",
    expect.objectContaining({ cache: "no-store", redirect: "error" }),
  );
});

it("requests the original for opt-in GIF playback because GIF thumbnails are static", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(new TextEncoder().encode("GIF89a"), {
      headers: { "Content-Type": "image/gif" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);

  const bytes = await loadPreviewMedia(
    "media-id",
    new AbortController().signal,
    true,
  );

  expect(bytes?.byteLength).toBe(6);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/media/media-id",
    expect.objectContaining({ cache: "no-store", redirect: "error" }),
  );
});
