import { afterEach, expect, it, vi } from "vitest";

import {
  homepageMediaIds,
  homepageMediaVariants,
  loadPreviewMedia,
  previewMediaVariants,
} from "./preview-media";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("allows only variants advertised by the current preview snapshot", () => {
  const variant = {
    id: "medium" as const,
    version: 1,
    width: 640,
    height: 480,
    mime: "image/webp",
    size: 100,
    url: "/media/lake/variants/medium",
  };
  expect(
    previewMediaVariants({
      title: "Draft",
      slug: "draft",
      content: "",
      excerpt: null,
      layout: "GALLERY",
      pageDocument: null,
      gallery: [{ id: "lake", url: "/media/lake", variants: [variant] }],
    }),
  ).toEqual(new Set(["lake:medium"]));
});

it("requests an authorized named variant without changing delivery boundaries", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(new Uint8Array([1]), {
      headers: { "Content-Type": "image/webp" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);

  await loadPreviewMedia("lake", new AbortController().signal, false, "medium");

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/media/lake/variants/medium",
    expect.objectContaining({ cache: "no-store", redirect: "error" }),
  );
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

it("allows the covers of the stories a Home page draft shows, so Live Preview can draw them", () => {
  const cover = {
    url: "/media/cover-1",
    alt: "",
    decorative: true as const,
    width: 640,
    height: 360,
    variants: [
      {
        id: "small" as const,
        version: 1,
        url: "/media/cover-1/variants/small",
        width: 320,
        height: 180,
      },
    ],
  };
  const homepage = {
    carousel: [],
    featured: [{ cover }],
    latest: [],
    categories: [],
    ticker: [],
  } as unknown as Parameters<typeof homepageMediaIds>[0];

  expect([...homepageMediaIds(homepage)]).toEqual(["cover-1"]);
  expect([...homepageMediaVariants(homepage)]).toEqual(["cover-1:small"]);
  expect(homepageMediaIds(undefined).size).toBe(0);
});
