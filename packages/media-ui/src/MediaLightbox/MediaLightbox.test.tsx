import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { MediaLightbox } from "./MediaLightbox";

import type { MediaLightboxImage } from "./MediaLightbox.types";

const hungarianLabels = {
  close: "Képnézegető bezárása",
  previous: "Előző kép",
  next: "Következő kép",
  loading: "Kép betöltése…",
  error: "A kép nem tölthető be.",
  retry: "Újrapróbálás",
  thumbnails: "Bélyegképek",
  counter: (position: number, total: number) =>
    `${position}. kép ${total} közül`,
};

const sunset: MediaLightboxImage = {
  id: "sunset",
  src: "/media/sunset/variants/large",
  previewSrc: "/media/sunset/variants/thumbnail",
  alt: "Naplemente a Balatonnál",
  width: 1600,
  height: 900,
  title: "Naplemente",
  dimensions: "1,600 × 900 px",
  caption: "Siófok, 2026 nyara",
};
const gallery: MediaLightboxImage[] = [
  sunset,
  { id: "pier", src: "/media/pier", alt: "Móló" },
  { id: "boat", src: "/media/boat", alt: "Vitorlás" },
];

function Viewer({
  images = gallery,
  initialIndex = 0,
  thumbnails = false,
}: {
  images?: MediaLightboxImage[];
  initialIndex?: number;
  thumbnails?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(initialIndex);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Galéria megnyitása
      </button>
      <MediaLightbox
        open={open}
        onClose={() => setOpen(false)}
        label="Képnézegető"
        labels={hungarianLabels}
        images={images}
        index={index}
        onIndexChange={setIndex}
        thumbnails={thumbnails}
      />
    </>
  );
}

function openViewer() {
  const opener = screen.getByRole("button", { name: "Galéria megnyitása" });
  opener.focus();
  fireEvent.click(opener);

  return {
    opener,
    dialog: screen.getByRole("dialog", { name: "Képnézegető" }),
  };
}

function displayed() {
  return screen.getByRole("img", { name: /./ });
}

it("shows pending and unavailable host images without making a public request", () => {
  const pending: MediaLightboxImage = {
    id: "private",
    src: null,
    alt: "Private",
  };
  const { rerender } = render(<Viewer images={[pending]} />);
  openViewer();

  expect(screen.getByText(hungarianLabels.loading)).toBeVisible();
  expect(screen.queryByRole("img", { name: "Private" })).toBeNull();

  rerender(<Viewer images={[{ ...pending, unavailable: true }]} />);
  expect(screen.getByRole("alert")).toHaveTextContent(hungarianLabels.error);
});

// The stage, around the image frame, receives touch gestures.
function swipeSurface() {
  const surface = displayed().parentElement?.parentElement;

  if (!surface) {
    throw new Error("Expected the image stage");
  }

  return surface;
}

function swipe(
  surface: Element,
  [dx, dy]: [number, number],
  { pointerType = "touch", cancel = false } = {},
) {
  fireEvent.pointerDown(surface, {
    pointerId: 1,
    pointerType,
    isPrimary: true,
    clientX: 200,
    clientY: 200,
  });
  fireEvent[cancel ? "pointerCancel" : "pointerUp"](surface, {
    pointerId: 1,
    pointerType,
    clientX: 200 + dx,
    clientY: 200 + dy,
  });
}

describe("MediaLightbox", () => {
  it("renders and requests no media until opened", () => {
    const { container } = render(<Viewer />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows one image without navigation, describes it by its caption and returns focus on close", () => {
    render(<Viewer images={[sunset]} thumbnails />);
    const { opener } = openViewer();

    const dialog = screen.getByRole("dialog", {
      name: "Képnézegető",
      description: "Siófok, 2026 nyara",
    });
    const close = screen.getByRole("button", { name: hungarianLabels.close });

    expect(close).toHaveFocus();
    expect(displayed()).toHaveAccessibleName(sunset.alt);
    expect(within(dialog).getByText("Naplemente")).toBeVisible();
    expect(within(dialog).getByText("1,600 × 900 px")).toBeVisible();
    expect(
      within(dialog).getByText("Naplemente").closest("figcaption"),
    ).toContainElement(within(dialog).getByText("1,600 × 900 px"));
    expect(within(dialog).getAllByRole("button")).toEqual([close]);
    expect(within(dialog).queryByText(/kép .* közül/)).toBeNull();

    fireEvent.click(close);

    expect(dialog).not.toHaveAttribute("open");
    expect(opener).toHaveFocus();
  });

  it("navigates circularly with the side controls without moving focus and announces a localized counter", () => {
    render(<Viewer />);
    const { dialog } = openViewer();
    const previous = within(dialog).getByRole("button", { name: "Előző kép" });
    const counter = within(dialog).getByText("1. kép 3 közül");

    expect(counter).toHaveAttribute("aria-live", "polite");

    previous.focus();
    fireEvent.click(previous);

    expect(displayed()).toHaveAccessibleName("Vitorlás");
    expect(counter).toHaveTextContent("3. kép 3 közül");
    expect(previous).toHaveFocus();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Következő kép" }),
    );

    expect(displayed()).toHaveAccessibleName(sunset.alt);
  });

  it("navigates with unmodified arrow keys inside the viewer only", () => {
    render(<Viewer />);
    const { dialog } = openViewer();
    const close = within(dialog).getByRole("button", {
      name: hungarianLabels.close,
    });

    fireEvent.keyDown(close, { key: "ArrowRight" });

    expect(displayed()).toHaveAccessibleName("Móló");
    expect(close).toHaveFocus();

    fireEvent.keyDown(close, { key: "ArrowLeft", altKey: true });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });

    expect(displayed()).toHaveAccessibleName("Móló");

    fireEvent.keyDown(close, { key: "ArrowLeft" });
    fireEvent.keyDown(close, { key: "ArrowLeft" });

    expect(displayed()).toHaveAccessibleName("Vitorlás");
  });

  describe("touch swipes", () => {
    it.each([
      ["a left swipe shows the next image", [-80, 10], {}, "Móló"],
      ["a right swipe wraps to the last image", [80, -10], {}, "Vitorlás"],
      ["a short swipe is a tap", [-40, 0], {}, sunset.alt],
      ["a mostly vertical movement scrolls", [-80, 70], {}, sunset.alt],
      ["a cancelled gesture", [-120, 0], { cancel: true }, sunset.alt],
      ["a mouse drag", [-120, 0], { pointerType: "mouse" }, sunset.alt],
    ] as const)("%s", (_case, movement, options, expected) => {
      render(<Viewer />);
      openViewer();

      swipe(swipeSurface(), [...movement], options);

      expect(displayed()).toHaveAccessibleName(expected);
    });

    it("ignores a multi-finger gesture", () => {
      render(<Viewer />);
      openViewer();
      const stage = swipeSurface();

      fireEvent.pointerDown(stage, {
        pointerId: 1,
        pointerType: "touch",
        isPrimary: true,
        clientX: 200,
        clientY: 200,
      });
      fireEvent.pointerDown(stage, {
        pointerId: 2,
        pointerType: "touch",
        isPrimary: false,
        clientX: 260,
        clientY: 200,
      });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 100, clientY: 200 });

      expect(displayed()).toHaveAccessibleName(sunset.alt);
    });
  });

  describe("image loading", () => {
    it("shows the preview and a loading message until the display image loads", () => {
      const { container } = render(<Viewer images={[sunset]} />);
      openViewer();
      const preview = container.ownerDocument.querySelector(
        `img[src="${sunset.previewSrc}"]`,
      );

      expect(preview).toHaveAttribute("alt", "");
      expect(screen.getByText(hungarianLabels.loading)).toBeVisible();

      fireEvent.load(displayed());

      expect(screen.queryByText(hungarianLabels.loading)).toBeNull();
      expect(
        container.ownerDocument.querySelector(
          `img[src="${sunset.previewSrc}"]`,
        ),
      ).toBeNull();
    });

    it("ignores a late load event from an image the user navigated away from", () => {
      render(<Viewer />);
      const { dialog } = openViewer();
      const first = displayed();

      fireEvent.keyDown(
        within(dialog).getByRole("button", { name: hungarianLabels.close }),
        { key: "ArrowRight" },
      );
      fireEvent.load(first);

      expect(displayed()).toHaveAccessibleName("Móló");
      expect(screen.getByText(hungarianLabels.loading)).toBeVisible();
    });

    it("reports a failed image, keeps navigation available and retries without losing focus", () => {
      render(<Viewer />);
      const { dialog } = openViewer();

      fireEvent.error(displayed());

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(hungarianLabels.error);

      const retry = within(alert).getByRole("button", { name: "Újrapróbálás" });
      retry.focus();
      fireEvent.click(retry);

      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText(hungarianLabels.loading)).toBeVisible();
      expect(dialog.contains(document.activeElement)).toBe(true);

      fireEvent.error(displayed());
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Következő kép" }),
      );

      expect(screen.queryByRole("alert")).toBeNull();
      expect(displayed()).toHaveAccessibleName("Móló");
    });
  });

  describe("thumbnail strip", () => {
    it("selects images directly, marks the active one and can be hidden", () => {
      render(<Viewer thumbnails />);
      const { dialog } = openViewer();
      const strip = within(dialog).getByRole("navigation", {
        name: "Bélyegképek",
      });
      const toggle = within(dialog).getByRole("button", {
        name: "Bélyegképek",
        expanded: true,
      });

      fireEvent.click(
        within(strip).getByRole("button", { name: "3. kép 3 közül" }),
      );

      expect(displayed()).toHaveAccessibleName("Vitorlás");
      expect(
        within(strip).getByRole("button", { name: "3. kép 3 közül" }),
      ).toHaveAttribute("aria-current", "true");
      expect(
        within(strip).getByRole("button", { name: "1. kép 3 közül" }),
      ).not.toHaveAttribute("aria-current");

      toggle.focus();
      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(within(dialog).queryByRole("navigation")).toBeNull();
      expect(toggle).toHaveFocus();
    });

    it("is only offered for galleries when the host enables it", () => {
      render(<Viewer />);
      const { dialog } = openViewer();

      expect(within(dialog).queryByRole("navigation")).toBeNull();
      expect(
        within(dialog).queryByRole("button", { name: "Bélyegképek" }),
      ).toBeNull();
    });
  });

  describe("changing collections", () => {
    function ChangingViewer() {
      const [images, setImages] = useState(gallery);
      const [index, setIndex] = useState(2);

      return (
        <>
          <button type="button" onClick={() => setImages([sunset])}>
            Shrink
          </button>
          <button type="button" onClick={() => setImages([])}>
            Empty
          </button>
          <MediaLightbox
            open
            onClose={() => {}}
            label="Képnézegető"
            labels={hungarianLabels}
            images={images}
            index={index}
            onIndexChange={setIndex}
          />
        </>
      );
    }

    it("clamps the active image and keeps focus in the viewer when navigation disappears", () => {
      render(<ChangingViewer />);
      const dialog = screen.getByRole("dialog", { name: "Képnézegető" });
      within(dialog).getByRole("button", { name: "Következő kép" }).focus();

      act(() => {
        screen.getByText("Shrink", { selector: "button" }).click();
      });

      expect(displayed()).toHaveAccessibleName(sunset.alt);
      expect(
        within(dialog).queryByRole("button", { name: "Következő kép" }),
      ).toBeNull();
      expect(dialog.contains(document.activeElement)).toBe(true);

      act(() => {
        screen.getByText("Empty", { selector: "button" }).click();
      });

      expect(screen.queryByRole("img")).toBeNull();
      expect(
        within(dialog).getByRole("button", { name: hungarianLabels.close }),
      ).toBeVisible();
    });
  });
});
