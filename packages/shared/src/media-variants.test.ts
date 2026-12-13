import { describe, expect, it } from "vitest";

import {
  imageVariantConfig,
  ImageVariantIdSchema,
  ImageVariantSchema,
  imageViewerSources,
  MediaMetadataSchema,
  selectImageVariant,
  type ImageVariant,
} from "./media";

describe("image variants", () => {
  it("defines fixed bounded presets and processing policy", () => {
    expect(imageVariantConfig).toEqual({
      version: 1,
      fit: "inside",
      withoutEnlargement: true,
      omitRedundant: true,
      gifFrame: "first",
      presets: {
        thumbnail: 160,
        small: 320,
        medium: 640,
        large: 1280,
        xl: 1920,
      },
    });
    expect(ImageVariantIdSchema.options).toEqual(
      Object.keys(imageVariantConfig.presets),
    );
  });

  it("accepts completed variant metadata and rejects invalid values", () => {
    const variant = {
      id: "small",
      version: 1,
      width: 320,
      height: 180,
      mime: "image/webp",
      size: 1234,
      url: "/media/asset/variants/small",
    };

    expect(ImageVariantSchema.parse(variant)).toEqual(variant);
    expect(
      ImageVariantSchema.safeParse({ ...variant, id: "arbitrary" }).success,
    ).toBe(false);
    expect(ImageVariantSchema.safeParse({ ...variant, width: 0 }).success).toBe(
      false,
    );
    expect(
      ImageVariantSchema.safeParse({ ...variant, mime: "text/html" }).success,
    ).toBe(false);
  });

  it("preserves canonical metadata without variants", () => {
    const canonical = {
      id: "asset",
      url: "/media/asset",
      alt: null,
      mime: "image/gif",
      width: 20,
      height: 10,
    };

    expect(MediaMetadataSchema.parse(canonical)).toEqual(canonical);
  });
});

describe("image variant selection", () => {
  const variant = (id: ImageVariant["id"], width: number, height: number) => ({
    id,
    version: 1,
    width,
    height,
    mime: "image/webp",
    size: 100,
    url: `/media/asset/variants/${id}`,
  });
  const portrait = [
    variant("large", 720, 1280),
    variant("thumbnail", 90, 160),
    variant("small", 180, 320),
  ];

  it("selects the smallest derivative whose longest edge covers the request", () => {
    expect(selectImageVariant(portrait, 160)?.id).toBe("thumbnail");
    expect(selectImageVariant(portrait, 161)?.id).toBe("small");
    expect(selectImageVariant(portrait, 1280)?.id).toBe("large");
  });

  it("leaves the canonical fallback to the consumer when no derivative covers the request", () => {
    expect(selectImageVariant(portrait, 1920)).toBeUndefined();
    expect(selectImageVariant(undefined, 160)).toBeUndefined();
  });

  it("derives viewer sources beneath the host canonical URL", () => {
    expect(
      imageViewerSources(
        { width: 900, variants: portrait },
        "/api/media/asset",
      ),
    ).toEqual({
      src: "/api/media/asset/variants/large",
      srcSet:
        "/api/media/asset/variants/thumbnail 90w, /api/media/asset/variants/small 180w, /api/media/asset/variants/large 720w, /api/media/asset 900w",
      previewSrc: "/api/media/asset/variants/thumbnail",
    });
    expect(
      imageViewerSources({ width: 720, variants: portrait }, "/media/asset")
        .srcSet,
    ).not.toContain("/media/asset ");
  });

  it("uses the canonical image alone when no derivative exists", () => {
    expect(imageViewerSources({ width: 120 }, "/media/asset")).toEqual({
      src: "/media/asset",
      srcSet: undefined,
      previewSrc: undefined,
    });
  });
});
