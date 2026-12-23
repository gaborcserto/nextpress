import { afterEach, expect, it, vi } from "vitest";

import { requestPreviewMedia } from "./request-preview-media";

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

it("accepts preview image bytes only from the configured host and matching request", async () => {
  const origin = "https://admin.example.invalid";
  const session = "11111111-1111-4111-8111-111111111111";
  const host = { postMessage: vi.fn() };
  vi.stubGlobal("opener", host);
  window.location.hash = session;
  const abort = new AbortController();
  const accepted = Uint8Array.of(137, 80, 78, 71).buffer;

  const result = requestPreviewMedia(origin, "image", abort.signal);
  const [request, recipient] = host.postMessage.mock.calls[0];
  expect(recipient).toBe(origin);

  function send(payload: object, from: string, source: object) {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: from,
        source: source as Window,
        data: {
          ...request,
          type: "nextpress:media-response",
          ...payload,
        },
      }),
    );
  }

  send({ bytes: null }, "https://example.invalid", host);
  send({ bytes: null }, origin, window);
  send({ bytes: null, id: "another-image" }, origin, host);
  send({ bytes: accepted }, origin, host);

  await expect(result).resolves.toEqual(accepted);
});

it("asks the host for the original only when GIF playback needs it", () => {
  const host = { postMessage: vi.fn() };
  vi.stubGlobal("opener", host);
  window.location.hash = "11111111-1111-4111-8111-111111111111";
  const abort = new AbortController();

  void requestPreviewMedia(
    "https://admin.example.invalid",
    "still",
    abort.signal,
  );
  void requestPreviewMedia(
    "https://admin.example.invalid",
    "loop",
    abort.signal,
    { original: true },
  );
  abort.abort();

  const [[still], [loop]] = host.postMessage.mock.calls;
  expect(still).not.toHaveProperty("original");
  expect(loop).toMatchObject({ id: "loop", original: true });
});

it("sends an explicitly selected derivative through the preview channel", () => {
  const host = { postMessage: vi.fn() };
  vi.stubGlobal("opener", host);
  window.location.hash = "11111111-1111-4111-8111-111111111111";
  const abort = new AbortController();

  void requestPreviewMedia(
    "https://admin.example.invalid",
    "lake",
    abort.signal,
    { variant: "medium" },
  );
  abort.abort();

  expect(host.postMessage.mock.calls[0][0]).toMatchObject({
    id: "lake",
    variant: "medium",
  });
});
