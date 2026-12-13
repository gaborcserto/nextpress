import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ContentMediaImage, PreviewMediaContext } from "./ContentMediaImage";

import type { PreviewMediaLoader } from "./ContentMediaImage.types";

const gifBytes = new TextEncoder().encode("GIF89a").buffer;

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        private readonly callback: (
          entries: Partial<IntersectionObserverEntry>[],
        ) => void,
      ) {}

      observe() {
        this.callback([{ isIntersecting: true }]);
      }

      disconnect() {}
    },
  );
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: vi.fn(() => "blob:preview-gif"),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPreview(load: PreviewMediaLoader, gif?: boolean) {
  render(
    <PreviewMediaContext.Provider value={load}>
      <ContentMediaImage
        src="/media/loop"
        alt="Looping animation"
        width={100}
        height={100}
        gif={gif}
      />
    </PreviewMediaContext.Provider>,
  );
}

it("requests the original of a preview GIF and keeps playback on demand", async () => {
  const load = vi.fn<PreviewMediaLoader>().mockResolvedValue(gifBytes);

  renderPreview(load, true);

  expect(
    await screen.findByRole("button", { name: /Show GIF/ }),
  ).toBeInTheDocument();
  expect(load).toHaveBeenCalledWith("loop", expect.any(AbortSignal), true);
  expect(
    screen.queryByRole("img", { name: "Looping animation" }),
  ).not.toBeInTheDocument();
});

it("draws still preview images from the thumbnail", async () => {
  const load = vi.fn<PreviewMediaLoader>().mockResolvedValue(null);

  renderPreview(load);

  await waitFor(() => {
    expect(load).toHaveBeenCalledWith("loop", expect.any(AbortSignal), false);
  });
  expect(
    screen.getByRole("img", { name: "Looping animation" }),
  ).toBeInTheDocument();
});
