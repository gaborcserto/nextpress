import { describe, expect, it } from "vitest";

import {
  imageVariantConfig,
  ImageVariantIdSchema,
  ImageVariantSchema,
  MediaMetadataSchema,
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
