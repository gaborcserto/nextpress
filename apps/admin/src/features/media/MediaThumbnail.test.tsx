import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MediaThumbnail } from "./MediaThumbnail";

const asset = {
  id: "photo",
  url: "/media/photo",
  mime: "image/jpeg",
  alt: "A photo",
  variants: [
    {
      id: "small" as const,
      version: 1,
      width: 320,
      height: 240,
      mime: "image/webp",
      size: 2000,
      url: "/media/photo/variants/small",
    },
  ],
};

describe("MediaThumbnail", () => {
  it("uses an authorized variant and falls back to the original on failure", () => {
    render(<MediaThumbnail asset={asset} />);
    const image = screen.getByRole("img", { name: "A photo" });

    expect(image).toHaveAttribute(
      "src",
      "http://localhost:3000/api/media/photo/variants/small",
    );
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", "/api/media/photo");
  });

  it("keeps animated GIF playback on the original", () => {
    render(<MediaThumbnail asset={{ ...asset, mime: "image/gif" }} showGif />);

    expect(screen.getByRole("img", { name: "A photo" })).toHaveAttribute(
      "src",
      "http://localhost:3000/api/media/photo",
    );
  });
});
