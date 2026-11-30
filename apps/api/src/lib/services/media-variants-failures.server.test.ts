import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ encode: vi.fn() }));

vi.mock("./media-image.server", () => ({
  maxImagePixels: 16_000_000,
  inspectMediaImage: async () => ({
    image: {
      clone: () => ({
        timeout: () => ({
          raw: () => ({ toBuffer: async () => Buffer.alloc(1) }),
        }),
      }),
    },
    metadata: { width: 2000 },
    frameHeight: 1000,
  }),
}));
vi.mock("sharp", () => ({
  default: () => {
    const chain = {
      autoOrient: () => chain,
      resize: () => chain,
      webp: () => chain,
      timeout: () => chain,
      toBuffer: mocks.encode,
    };

    return chain;
  },
}));

import { processImageVariants } from "./media-variants.server";

beforeEach(() => {
  mocks.encode.mockReset();
});

it("reports individual failures and continues processing later presets", async () => {
  mocks.encode
    .mockRejectedValueOnce(new Error("private detail"))
    .mockRejectedValueOnce(new Error("another detail"))
    .mockResolvedValue({
      data: Buffer.alloc(1),
      info: { width: 1, height: 1 },
    });
  const results: Parameters<Parameters<typeof processImageVariants>[2]>[0][] =
    [];
  await processImageVariants(
    Buffer.from("input"),
    "image/png",
    async (result) => {
      results.push(result);
    },
  );

  expect(results.slice(0, 2)).toEqual([
    { id: "thumbnail", status: "failed", reason: "processing" },
    { id: "small", status: "failed", reason: "processing" },
  ]);
  expect(
    results.slice(2).every((result) => result.status === "generated"),
  ).toBe(true);
});

it("does not return output exceeding the stored size limit", async () => {
  mocks.encode.mockResolvedValue({
    data: Buffer.alloc(8_388_609),
    info: { width: 1, height: 1 },
  });
  const results: Parameters<Parameters<typeof processImageVariants>[2]>[0][] =
    [];
  await processImageVariants(
    Buffer.from("input"),
    "image/png",
    async (result) => {
      results.push(result);
    },
  );

  expect(results).toHaveLength(5);
  expect(
    results.every(
      (result) =>
        result.status === "failed" && result.reason === "output_limit",
    ),
  ).toBe(true);
});
