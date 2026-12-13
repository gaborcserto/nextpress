import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { galleryLightboxImage } from "./GalleryLightbox";
import { MediaGallery } from "./MediaGallery";

import type { GalleryImage } from "@nextpress/shared/media";

const variant = (id: "thumbnail" | "large", width: number, height: number) => ({
  id,
  version: 1,
  width,
  height,
  mime: "image/webp",
  size: 100,
  url: `/media/lake/variants/${id}`,
});
const lake: GalleryImage = {
  id: "lake",
  url: "/media/lake",
  alt: "Lake at dawn",
  width: 2400,
  height: 1600,
  caption: "Early light",
  variants: [variant("large", 1280, 853), variant("thumbnail", 160, 107)],
};
const decorative: GalleryImage = {
  id: "texture",
  url: "/media/texture",
  alt: "",
  width: 120,
  height: 80,
};
const animation: GalleryImage = {
  id: "loop",
  url: "/media/loop",
  alt: "Looping animation",
  width: 100,
  height: 100,
  gif: true,
};

describe("MediaGallery", () => {
  it("links still images to their public originals so the gallery works without JavaScript", () => {
    render(<MediaGallery images={[lake, animation, decorative]} lightbox />);

    expect(screen.getByRole("link", { name: "Lake at dawn" })).toHaveAttribute(
      "href",
      "/media/lake",
    );
    expect(
      screen.getByRole("link", { name: "Open image 2 in the viewer" }),
    ).toHaveAttribute("href", "/media/texture");
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Show GIF · Looping animation" }),
    ).toBeVisible();
  });

  it("keeps galleries without the viewer, such as Live Preview, unlinked", () => {
    render(<MediaGallery images={[lake]} />);

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("img", { name: "Lake at dawn" })).toBeVisible();
  });
});

describe("galleryLightboxImage", () => {
  it("serves completed variants and the wider original through the public media proxy", () => {
    expect(galleryLightboxImage(lake)).toEqual({
      id: "lake",
      src: "/media/lake/variants/large",
      srcSet:
        "/media/lake/variants/thumbnail 160w, /media/lake/variants/large 1280w, /media/lake 2400w",
      previewSrc: "/media/lake/variants/thumbnail",
      alt: "Lake at dawn",
      width: 2400,
      height: 1600,
      caption: "Early light",
    });
  });

  it("falls back to the canonical original when no derivative exists", () => {
    expect(galleryLightboxImage(decorative)).toMatchObject({
      src: "/media/texture",
      srcSet: undefined,
      previewSrc: undefined,
    });
  });
});
