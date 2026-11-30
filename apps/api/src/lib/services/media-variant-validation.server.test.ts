import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createDerivativeKey, derivativeStorage } from "./media-storage.server";
import { validateStoredVariant } from "./media-variant-validation.server";

const sourceKey = "e5ec1005-0000-4000-8000-000000000001.png";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "nextpress-variant-validation-"));
  vi.stubEnv("MEDIA_STORAGE_ROOT", root);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

it("fully decodes valid WebP and rejects corrupt bytes and inconsistent metadata", async () => {
  const webp = await sharp({
    create: { width: 80, height: 40, channels: 3, background: "red" },
  })
    .webp()
    .toBuffer();

  const png = await sharp({
    create: { width: 80, height: 40, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();

  const makeKey = () => createDerivativeKey("asset", sourceKey, "thumbnail", 1);
  const key = makeKey();
  await derivativeStorage.put(key, webp);
  const metadata = {
    key,
    variant: "thumbnail" as const,
    width: 80,
    height: 40,
    size: webp.length,
    format: "webp",
    mime: "image/webp",
  };

  expect(await validateStoredVariant(metadata)).toBe("valid");
  expect(await validateStoredVariant({ ...metadata, width: 81 })).toBe(
    "invalid",
  );
  expect(
    await validateStoredVariant({ ...metadata, size: webp.length + 1 }),
  ).toBe("invalid");
  expect(
    await validateStoredVariant({
      ...metadata,
      variant: "thumbnail",
      width: 161,
    }),
  ).toBe("invalid");

  for (const bytes of [
    Buffer.alloc(0),
    webp.subarray(0, Math.floor(webp.length / 2)),
    Buffer.from("invalid"),
    png,
  ]) {
    const other = makeKey();
    await derivativeStorage.put(other, bytes);
    expect(
      await validateStoredVariant({
        ...metadata,
        key: other,
        size: bytes.length,
      }),
    ).toBe("invalid");
  }
});

it("distinguishes a missing object from a transient read error", async () => {
  const key = createDerivativeKey("asset", sourceKey, "thumbnail", 1);
  const metadata = {
    key,
    variant: "thumbnail" as const,
    width: 80,
    height: 40,
    size: 1,
    format: "webp",
    mime: "image/webp",
  };
  expect(await validateStoredVariant(metadata)).toBe("invalid");
  const read = vi
    .spyOn(derivativeStorage, "readBounded")
    .mockRejectedValueOnce(
      Object.assign(new Error("unavailable"), { code: "EIO" }),
    );

  expect(await validateStoredVariant(metadata)).toBe("storage_error");
  read.mockRestore();
});

it("rejects animated WebP even when its first frame matches", async () => {
  const frames = Buffer.concat([
    Buffer.alloc(80 * 40 * 3, 255),
    Buffer.alloc(80 * 40 * 3),
  ]);

  const animated = await sharp(frames, {
    raw: { width: 80, height: 80, pageHeight: 40, channels: 3 },
  })
    .webp({ delay: [100, 100] })
    .toBuffer();

  const key = createDerivativeKey("asset", sourceKey, "thumbnail", 1);
  await derivativeStorage.put(key, animated);

  expect(
    await validateStoredVariant({
      key,
      variant: "thumbnail",
      width: 80,
      height: 40,
      size: animated.length,
      format: "webp",
      mime: "image/webp",
    }),
  ).toBe("invalid");
});
