import sharp from "sharp";
import { expect, it } from "vitest";

import {
  ImageVariantError,
  processImageVariants,
} from "./media-variants.server";

async function collect(bytes: Buffer, mime: string) {
  const results: Parameters<Parameters<typeof processImageVariants>[2]>[0][] =
    [];
  await processImageVariants(bytes, mime, async (result) => {
    results.push(result);
  });

  return results;
}

it.each([
  [2100, 1050],
  [1050, 2100],
  [2100, 2100],
])("resizes %i by %i inside each bounding box", async (width, height) => {
  const input = await sharp({
    create: { width, height, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();

  const results = await collect(input, "image/png");

  expect(results.map((result) => result.id)).toEqual([
    "thumbnail",
    "small",
    "medium",
    "large",
    "xl",
  ]);

  for (const [index, result] of results.entries()) {
    expect(result.status).toBe("generated");

    if (result.status !== "generated") {
      throw new Error("Expected generated variant");
    }

    const metadata = await sharp(result.data).metadata();
    expect(Math.max(result.width, result.height)).toBe(
      [160, 320, 640, 1280, 1920][index],
    );
    expect(result.width / result.height).toBeCloseTo(width / height, 2);
    expect(result).toMatchObject({
      version: 1,
      format: "webp",
      mime: "image/webp",
      size: result.data.length,
    });
    expect(metadata).toMatchObject({
      width: result.width,
      height: result.height,
      format: "webp",
    });
  }
});

it.each([
  ["png", "image/png"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
] as const)("processes normalized %s", async (format, mime) => {
  const input = await sharp({
    create: { width: 400, height: 200, channels: 3, background: "blue" },
  })
    .toFormat(format)
    .toBuffer();

  const results = await collect(input, mime);
  expect(results.map((result) => result.status)).toEqual([
    "generated",
    "generated",
    "skipped",
    "skipped",
    "skipped",
  ]);
});

it("preserves transparency and leaves a small canonical image unchanged", async () => {
  const input = await sharp({
    create: { width: 200, height: 100, channels: 4, background: "#ff000000" },
  })
    .png()
    .toBuffer();

  const copy = Buffer.from(input);
  const results = await collect(input, "image/png");
  const first = results[0];

  expect(first.status).toBe("generated");

  if (first.status !== "generated") {
    throw new Error("Expected generated variant");
  }

  expect((await sharp(first.data).ensureAlpha().raw().toBuffer())[3]).toBe(0);
  expect(results.slice(1).every((result) => result.status === "skipped")).toBe(
    true,
  );
  expect(input.equals(copy)).toBe(true);
});

it("creates a static first-frame GIF thumbnail without changing animation", async () => {
  const pixels = Buffer.concat([
    Buffer.alloc(200 * 100 * 3, 255),
    Buffer.alloc(200 * 100 * 3),
  ]);

  const input = await sharp(pixels, {
    raw: { width: 200, height: 200, pageHeight: 100, channels: 3 },
  })
    .gif({ delay: [100, 100] })
    .toBuffer();

  const copy = Buffer.from(input);
  const results = await collect(input, "image/gif");
  const first = results[0];

  expect(first.status).toBe("generated");

  if (first.status !== "generated") {
    throw new Error("Expected generated variant");
  }

  expect(await sharp(first.data, { animated: true }).metadata()).toMatchObject({
    width: 160,
    height: 80,
    format: "webp",
  });

  const firstPixel = await sharp(first.data).removeAlpha().raw().toBuffer();
  expect([...firstPixel.subarray(0, 3)].every((channel) => channel > 240)).toBe(
    true,
  );
  expect((await sharp(input, { animated: true }).metadata()).pages).toBe(2);
  expect(input.equals(copy)).toBe(true);
});

it("rejects malformed or unsupported inputs with a controlled error", async () => {
  await expect(collect(Buffer.from("bad"), "image/png")).rejects.toMatchObject({
    code: "invalid_source",
  });
  await expect(
    collect(Buffer.from("bad"), "image/svg+xml"),
  ).rejects.toBeInstanceOf(ImageVariantError);
});

it("rejects dimensions above the processing limit", async () => {
  const input = await sharp({
    create: { width: 8193, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await expect(collect(input, "image/png")).rejects.toMatchObject({
    code: "invalid_source",
  });
});

it("limits concurrent processors and releases slots after callbacks finish", async () => {
  const input = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();

  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let entered = 0;

  let signal = () => {};
  const bothEntered = new Promise<void>((resolve) => {
    signal = resolve;
  });

  const consume = async () => {
    entered++;

    if (entered === 2) {
      signal();
    }

    await gate;
  };
  const first = processImageVariants(input, "image/png", consume);
  const second = processImageVariants(input, "image/png", consume);

  try {
    await bothEntered;
    await expect(collect(input, "image/png")).rejects.toMatchObject({
      code: "busy",
    });
  } finally {
    release();
    await Promise.all([first, second]);
  }

  await expect(collect(input, "image/png")).resolves.toHaveLength(5);
});

it("rejects oversized input before decoding", async () => {
  await expect(
    collect(Buffer.alloc(8_388_609), "image/png"),
  ).rejects.toMatchObject({ code: "invalid_source" });
});
