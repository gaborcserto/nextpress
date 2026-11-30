import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();

  return {
    ...actual,
    open: async (filePath: string, flags: string, mode?: number) => {
      const file = await actual.open(filePath, flags, mode);

      if (filePath.endsWith(".tmp")) {
        vi.spyOn(file, "writeFile").mockRejectedValueOnce(
          new Error("injected write failure"),
        );
      }

      return file;
    },
  };
});

import { createDerivativeKey, derivativeStorage } from "./media-storage.server";

it("cleans its temporary file after a write failure", async () => {
  const root = await mkdtemp(
    path.join(tmpdir(), "nextpress-derivative-failure-"),
  );
  vi.stubEnv("MEDIA_STORAGE_ROOT", root);

  try {
    const key = createDerivativeKey(
      "asset",
      "e5ec1005-0000-4000-8000-000000000001.png",
      "small",
      1,
    );
    await expect(
      derivativeStorage.put(key, Buffer.from("data")),
    ).rejects.toThrow("injected write failure");
    expect(await derivativeStorage.exists(key)).toBe(false);
    expect(await readdir(path.join(root, "derivatives"))).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});
