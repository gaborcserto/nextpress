import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { CoverMediaField, GalleryMediaField } from "./EditorMediaFields";

import type { EditorImage } from "@nextpress/shared/media";

const { saveAlt } = vi.hoisted(() => ({ saveAlt: vi.fn() }));
vi.mock("./cover-alt.client", () => ({ saveCoverAltText: saveAlt }));

vi.mock("../MediaThumbnail", () => ({ MediaThumbnail: () => null }));
vi.mock("../MediaUploads/MediaUploads", () => ({
  MediaUploads: () => <div>Upload dropzone</div>,
}));
vi.mock("../MediaPicker/MediaPicker", () => ({
  MediaPicker: ({
    onConfirm,
    onCancel,
  }: {
    onConfirm: (assets: EditorImage[]) => void;
    onCancel: () => void;
  }) => (
    <div role="dialog">
      <button type="button" onClick={onCancel}>
        Cancel picker
      </button>
      <button
        type="button"
        onClick={() =>
          onConfirm([
            { id: "picked-image", url: "/media/picked-image", alt: "New alt" },
          ])
        }
      >
        Choose image
      </button>
    </div>
  ),
}));

it("opens the shared picker from the full-width cover action and selects an image", () => {
  const onChange = vi.fn();
  render(<CoverMediaField value={null} onChange={onChange} />);

  const selectButton = screen.getByRole("button", {
    name: "Choose from library",
  });

  expect(selectButton).toHaveClass("admin-button", "w-full");
  expect(selectButton.querySelector("svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );

  fireEvent.click(selectButton);
  fireEvent.click(screen.getByRole("button", { name: "Choose image" }));

  expect(onChange).toHaveBeenCalledWith({
    id: "picked-image",
    url: "/media/picked-image",
    alt: "New alt",
  });
});

it("shows a compact preview with its pixel size and keeps the replace dropzone beside it", () => {
  render(
    <CoverMediaField
      value={{
        id: "cover",
        url: "/media/cover",
        alt: "A cover image",
        filename: "cover.jpg",
        width: 800,
        height: 600,
      }}
      onChange={vi.fn()}
    />,
  );

  expect(screen.getByText("cover.jpg")).toBeVisible();
  expect(screen.getByText("800 × 600 px")).toBeVisible();
  expect(screen.getByText("Upload dropzone")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Remove cover image reference" }),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("provides a localized accessible name for removing a cover reference", () => {
  render(
    <CoverMediaField
      value={{ id: "cover", url: "/media/cover", filename: "cover.jpg" }}
      onChange={vi.fn()}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Remove cover image reference" }),
  ).toBeVisible();
});

it("views read-only gallery images in the shared viewer through authenticated media paths", () => {
  const gallery: EditorImage[] = [
    {
      id: "harbor",
      url: "/media/harbor",
      filename: "harbor.png",
      alt: "Harbor",
      width: 2000,
      height: 1000,
      variants: [
        {
          id: "thumbnail",
          version: 1,
          width: 160,
          height: 80,
          mime: "image/webp",
          size: 100,
          url: "/api/media/harbor/variants/thumbnail",
        },
      ],
    },
    { id: "loop", url: "/media/loop", filename: "loop.gif", mime: "image/gif" },
    { id: "field", url: "/media/field", filename: "field.png", alt: "Field" },
  ];
  render(<GalleryMediaField value={gallery} onChange={vi.fn()} readOnly />);

  expect(
    screen.queryByRole("button", { name: "View image loop.gif" }),
  ).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "View image field.png" }));

  const viewer = screen.getByRole("dialog", { name: "Image viewer" });
  expect(within(viewer).getByText("Image 2 of 2")).toBeVisible();
  expect(within(viewer).getByRole("img", { name: "Field" })).toHaveAttribute(
    "src",
    "/api/media/field",
  );

  fireEvent.click(within(viewer).getByRole("button", { name: "Next image" }));

  expect(within(viewer).getByRole("img", { name: "Harbor" })).toHaveAttribute(
    "srcset",
    "/api/media/harbor/variants/thumbnail 160w, /api/media/harbor 2000w",
  );
});

it("preserves the cover on picker cancellation and clears only the assignment", () => {
  const onChange = vi.fn();
  render(
    <CoverMediaField
      value={{ id: "old", url: "/media/old", alt: "Old alt" }}
      onChange={onChange}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Choose from library" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel picker" }));
  expect(onChange).not.toHaveBeenCalled();
  const remove = screen.getByRole("button", {
    name: "Remove cover image reference",
  });
  expect(remove).toHaveAttribute("title", "Remove cover image reference");
  fireEvent.click(remove);
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
});

it("does not restore the old cover when its alt save finishes after replacement", async () => {
  let finish: (value: string) => void = () => {};
  saveAlt.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      finish = resolve;
    }),
  );
  const onChange = vi.fn();
  const { rerender } = render(
    <CoverMediaField
      value={{ id: "old", url: "/media/old", alt: "Old alt" }}
      onChange={onChange}
    />,
  );
  const alt = screen.getByRole("textbox", { name: "Alternative text" });
  fireEvent.change(alt, { target: { value: "Edited old alt" } });
  fireEvent.blur(alt);
  expect(saveAlt).toHaveBeenCalledWith("old", "Edited old alt");
  rerender(
    <CoverMediaField
      value={{ id: "new", url: "/media/new", alt: "New alt" }}
      onChange={onChange}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Alternative text" })).toHaveValue(
    "New alt",
  );
  await act(async () => {
    finish("Edited old alt");
  });
  expect(onChange).not.toHaveBeenCalled();
});
