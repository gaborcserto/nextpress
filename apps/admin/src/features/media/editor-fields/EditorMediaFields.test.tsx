import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { CoverMediaField, GalleryMediaField } from "./EditorMediaFields";

import type { EditorImage } from "@nextpress/shared/media";

vi.mock("../MediaThumbnail", () => ({ MediaThumbnail: () => null }));
vi.mock("../MediaUploads/MediaUploads", () => ({
  MediaUploads: () => <div>Upload dropzone</div>,
}));
vi.mock("../MediaPicker/MediaPicker", () => ({
  MediaPicker: ({
    onConfirm,
  }: {
    onConfirm: (assets: EditorImage[]) => void;
  }) => (
    <div role="dialog">
      <button
        type="button"
        onClick={() =>
          onConfirm([{ id: "picked-image", url: "/media/picked-image" }])
        }
      >
        Choose image
      </button>
    </div>
  ),
}));

it("opens the shared picker from a centered ghost button and selects an image", () => {
  const onChange = vi.fn();
  render(<CoverMediaField value={null} onChange={onChange} />);

  const selectButton = screen.getByRole("button", {
    name: "Select from Media Library",
  });

  expect(selectButton).toHaveClass("admin-button-ghost");
  expect(selectButton.querySelector("svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  expect(selectButton.parentElement).toHaveClass("items-center");
  expect(selectButton.parentElement?.parentElement).toHaveClass("space-y-2");

  fireEvent.click(selectButton);
  fireEvent.click(screen.getByRole("button", { name: "Choose image" }));

  expect(onChange).toHaveBeenCalledWith({
    id: "picked-image",
    url: "/media/picked-image",
  });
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
