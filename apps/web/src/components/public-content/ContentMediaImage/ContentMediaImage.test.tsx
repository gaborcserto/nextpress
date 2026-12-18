import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  ContentMediaImage,
  ContentMediaProvider,
  PreviewMediaContext,
} from "./ContentMediaImage";

import type { PreviewMediaLoader } from "./ContentMediaImage.types";

const gifBytes = new TextEncoder().encode("GIF89a").buffer;

it("uses projected variants for referenced content images", () => {
  const variants = [
    {
      id: "large" as const,
      version: 1,
      width: 1280,
      height: 960,
      mime: "image/webp",
      size: 100,
      url: "/media/lake/variants/large",
    },
  ];
  render(
    <ContentMediaProvider
      media={[{ id: "lake", width: 2400, height: 1800, variants }]}
    >
      <ContentMediaImage
        src="/media/lake"
        alt="Lake"
        width={2400}
        height={1800}
      />
    </ContentMediaProvider>,
  );

  expect(screen.getByRole("img", { name: "Lake" })).toHaveAttribute(
    "src",
    "/media/lake/variants/large",
  );
});

it("uses a completed public variant and falls back if it is unavailable", () => {
  render(
    <ContentMediaImage
      src="/media/lake"
      alt="Lake"
      width={2400}
      height={1600}
      variantEdge={320}
      variants={[
        {
          id: "small",
          version: 1,
          width: 320,
          height: 213,
          mime: "image/webp",
          size: 100,
          url: "/media/lake/variants/small",
        },
      ]}
    />,
  );
  const image = screen.getByRole("img", { name: "Lake" });

  expect(new URL(image.getAttribute("src")!, location.href).pathname).toBe(
    "/media/lake/variants/small",
  );
  expect(image).toHaveAttribute(
    "srcset",
    "/media/lake/variants/small 320w, /media/lake 2400w",
  );
  fireEvent.error(image);
  expect(new URL(image.getAttribute("src")!, location.href).pathname).toBe(
    "/media/lake",
  );
  expect(image).not.toHaveAttribute("srcset");

  fireEvent.error(image);

  const fallback = screen.getByRole("img", { name: "Lake" });
  expect(fallback.tagName).toBe("SPAN");
  expect(fallback).toHaveStyle({ aspectRatio: "2400 / 1600" });
  expect(document.querySelector("img")).not.toBeInTheDocument();
});

it("offers smaller variants when no derivative reaches the target edge", () => {
  render(
    <ContentMediaImage
      src="/media/lake"
      alt="Lake"
      width={900}
      height={600}
      variants={[
        {
          id: "medium",
          version: 1,
          width: 640,
          height: 427,
          mime: "image/webp",
          size: 100,
          url: "/media/lake/variants/medium",
        },
      ]}
      sizes="100vw"
    />,
  );

  expect(screen.getByRole("img", { name: "Lake" })).toHaveAttribute(
    "srcset",
    "/media/lake/variants/medium 640w, /media/lake 900w",
  );
});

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
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:preview-gif");
      static revokeObjectURL = vi.fn();
    },
  );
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

it("requests an advertised preview variant and falls back to the thumbnail", async () => {
  const load = vi.fn<PreviewMediaLoader>().mockResolvedValue(null);
  render(
    <PreviewMediaContext.Provider value={load}>
      <ContentMediaImage
        src="/media/lake"
        alt="Lake"
        width={640}
        height={480}
        variantEdge={320}
        variants={[
          {
            id: "small",
            version: 1,
            width: 320,
            height: 240,
            mime: "image/webp",
            size: 100,
            url: "/media/lake/variants/small",
          },
        ]}
      />
    </PreviewMediaContext.Provider>,
  );

  await waitFor(() =>
    expect(load).toHaveBeenCalledWith(
      "lake",
      expect.any(AbortSignal),
      false,
      "small",
    ),
  );
  expect(load).toHaveBeenCalledWith("lake", expect.any(AbortSignal), false);
});

it("keeps the reserved preview geometry when the decoded image has a different ratio", async () => {
  const drawImage = vi.fn();
  const bitmap = { width: 200, height: 100, close: vi.fn() };
  const original = Object.getOwnPropertyDescriptor(
    HTMLCanvasElement.prototype,
    "getContext",
  );
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => ({ drawImage }),
  });
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));

  try {
    const load = vi
      .fn<PreviewMediaLoader>()
      .mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
    render(
      <PreviewMediaContext.Provider value={load}>
        <ContentMediaImage
          src="/media/lake"
          alt="Lake"
          width={300}
          height={300}
        />
      </PreviewMediaContext.Provider>,
    );

    await waitFor(() =>
      expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 75, 300, 150),
    );
    const canvas = screen.getByRole("img", { name: "Lake" });
    expect(canvas).toHaveAttribute("width", "300");
    expect(canvas).toHaveAttribute("height", "300");
  } finally {
    cleanup();

    if (original) {
      Object.defineProperty(
        HTMLCanvasElement.prototype,
        "getContext",
        original,
      );
    }
  }
});

it("requests private preview bytes through the authorized loader when opening the viewer", async () => {
  const load = vi
    .fn<PreviewMediaLoader>()
    .mockImplementation(async (_id, _signal, original) =>
      original ? new Uint8Array([1, 2, 3]).buffer : null,
    );
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });

  try {
    render(
      <PreviewMediaContext.Provider value={load}>
        <ContentMediaImage
          src="/media/loop"
          alt="Lake"
          width={100}
          height={100}
          viewer
        />
      </PreviewMediaContext.Provider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Open image 1 in the viewer: Lake" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Image viewer" }),
    ).toBeVisible();
    expect(load).toHaveBeenCalledWith("loop", expect.any(AbortSignal), true);
  } finally {
    cleanup();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  }
});
