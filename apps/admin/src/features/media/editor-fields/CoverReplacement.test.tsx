import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { CoverMediaField } from "./EditorMediaFields";

import type { EditorImage } from "@nextpress/shared/media";

const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("../MediaUploads/media-upload.client", () => ({
  uploadMediaFile: upload,
}));
vi.mock("../MediaThumbnail", () => ({ MediaThumbnail: () => null }));
vi.mock("../MediaViewer/MediaViewer", () => ({
  adminViewerImage: () => null,
  MediaViewer: () => null,
}));

const original: EditorImage = {
  id: "old",
  url: "/media/old",
  filename: "old.png",
  alt: "Old alt",
};
const replacement = {
  id: "new",
  url: "/media/new",
  filename: "new.png",
  alt: "New alt",
};
const file = new File(["image"], "new.png", { type: "image/png" });

function CoverHarness() {
  const [cover, setCover] = useState<EditorImage | null>(original);

  return <CoverMediaField value={cover} onChange={setCover} />;
}

it.each(["drop", "browse"])(
  "replaces a cover through %s and initializes the new alt",
  async (method) => {
    upload.mockReset().mockResolvedValueOnce(replacement);
    const { container } = render(<CoverHarness />);

    if (method === "drop") {
      const zone = container.querySelector("fieldset > section");
      expect(zone).not.toBeNull();

      if (!zone) {
        return;
      }

      fireEvent.drop(zone, { dataTransfer: { files: [file] } });
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Browse file" }));
      const input = container.querySelector('input[type="file"]');
      expect(input).not.toBeNull();

      if (!input) {
        return;
      }

      fireEvent.change(input, { target: { files: [file] } });
    }

    expect(await screen.findByText("new.png")).toBeVisible();
    expect(screen.queryByText("old.png")).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Alternative text" }),
    ).toHaveValue("New alt");
    expect(upload).toHaveBeenCalledTimes(1);
  },
);

it("retains the current cover and alt when a replacement upload fails", async () => {
  upload.mockReset().mockRejectedValueOnce(new Error("failure"));
  const { container } = render(<CoverHarness />);
  const input = container.querySelector('input[type="file"]');
  expect(input).not.toBeNull();

  if (!input) {
    return;
  }

  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole("button", { name: "Retry" })).toBeVisible();
  expect(screen.getByText("old.png")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Alternative text" })).toHaveValue(
    "Old alt",
  );
});
