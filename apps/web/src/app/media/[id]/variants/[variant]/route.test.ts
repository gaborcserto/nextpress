import { requestIdHeader } from "@nextpress/shared/request-correlation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GET } from "./route";

const upstream = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", upstream);
  vi.stubEnv("API_INTERNAL_ORIGIN", "http://api.test");
  vi.stubEnv(
    "NEXTPRESS_REQUEST_CORRELATION_SECRET",
    "test-shared-correlation-key-at-least-32-bytes",
  );
  upstream.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("forwards public variants without browser credentials and preserves no-store", async () => {
  upstream.mockResolvedValue(
    new Response(new Uint8Array([82, 73, 70, 70]), {
      headers: { "Content-Type": "image/webp" },
    }),
  );

  const response = await GET(
    new Request("http://web.test/media/image/variants/thumbnail", {
      headers: { cookie: "private-session", authorization: "private-token" },
    }),
    {
      params: Promise.resolve({ id: "image", variant: "thumbnail" }),
    },
  );

  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toBe("image/webp");
  expect(upstream).toHaveBeenCalledWith(
    "http://api.test/api/public/media/image/variants/thumbnail",
    expect.objectContaining({
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
    }),
  );
  expect(response.headers.has(requestIdHeader)).toBe(true);
});

it("rejects invalid media and preset path segments without contacting the API", async () => {
  const invalidMedia = await GET(
    new Request("http://web.test/media/../variants/thumbnail"),
    { params: Promise.resolve({ id: "../private", variant: "thumbnail" }) },
  );

  const invalidPreset = await GET(
    new Request("http://web.test/media/image/variants/unknown"),
    { params: Promise.resolve({ id: "image", variant: "../private" }) },
  );

  expect(invalidMedia.status).toBe(404);
  expect(invalidPreset.status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});

function variantRequest(variant: string) {
  return GET(new Request(`http://web.test/media/image/variants/${variant}`), {
    params: Promise.resolve({ id: "image", variant }),
  });
}

function upstreamImage(mime: string, bytes = new Uint8Array([1, 2, 3])) {
  return new Response(bytes, {
    headers: { "Content-Type": mime, "Content-Length": String(bytes.length) },
  });
}

it.each(["image/webp", "image/png", "image/jpeg"])(
  "delivers a %s thumbnail, including the API's canonical fallback, with nosniff",
  async (mime) => {
    upstream.mockResolvedValue(upstreamImage(mime));

    const response = await variantRequest("thumbnail");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(mime);
    expect(response.headers.get("Content-Length")).toBe("3");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  },
);

it.each([
  ["a canonical format for a larger preset", "large", "image/png"],
  ["an unsupported thumbnail type", "thumbnail", "text/html"],
  ["a missing thumbnail type", "thumbnail", ""],
])("rejects %s without forwarding the body", async (_case, variant, mime) => {
  const cancel = vi.fn();
  upstream.mockResolvedValue(
    new Response(new ReadableStream({ cancel }), {
      headers: { "Content-Type": mime },
    }),
  );

  const response = await variantRequest(variant);

  expect(response.status).toBe(503);
  expect(response.body).toBeNull();
  expect(cancel).toHaveBeenCalledOnce();
});

it("keeps unpublished or revoked variants not found", async () => {
  upstream.mockResolvedValue(new Response(null, { status: 404 }));

  const response = await variantRequest("thumbnail");

  expect(response.status).toBe(404);
  expect(response.body).toBeNull();
});
