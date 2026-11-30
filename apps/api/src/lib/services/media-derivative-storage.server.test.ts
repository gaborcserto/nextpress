import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  createDerivativeKey,
  derivativeStorage,
  mediaStorage,
} from "./media-storage.server";

let root: string;
const canonical = "e5ec1005-0000-4000-8000-000000000001.png";

const key = () => createDerivativeKey("asset", canonical, "thumbnail", 1);

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "nextpress-derivatives-"));
  vi.stubEnv("MEDIA_STORAGE_ROOT", root);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

it("writes and reads exact bytes with unique attempt keys", async () => {
  const first = key();
  const second = key();
  const bytes = Buffer.from([1, 2, 3]);
  expect(first).not.toBe(second);
  await derivativeStorage.put(first, bytes);
  expect(await derivativeStorage.exists(first)).toBe(true);
  expect(await derivativeStorage.read(first)).toEqual(bytes);
  expect(await derivativeStorage.exists(second)).toBe(false);
  await expect(derivativeStorage.read(second)).rejects.toMatchObject({
    code: "ENOENT",
  });
});

it("binds the stable part of a key to each derivative identity field", () => {
  const base = createDerivativeKey("asset", canonical, "thumbnail", 1).slice(
    0,
    64,
  );

  expect(key().slice(0, 64)).toBe(base);
  expect(
    createDerivativeKey("other", canonical, "thumbnail", 1).slice(0, 64),
  ).not.toBe(base);
  expect(
    createDerivativeKey(
      "asset",
      "e5ec1005-0000-4000-8000-000000000002.png",
      "thumbnail",
      1,
    ).slice(0, 64),
  ).not.toBe(base);
  expect(
    createDerivativeKey("asset", canonical, "small", 1).slice(0, 64),
  ).not.toBe(base);
  expect(
    createDerivativeKey("asset", canonical, "thumbnail", 2).slice(0, 64),
  ).not.toBe(base);
});

it("never overwrites or removes another concurrent attempt's output", async () => {
  const shared = key();

  const outcomes = await Promise.allSettled([
    derivativeStorage.put(shared, Buffer.from("first")),
    derivativeStorage.put(shared, Buffer.from("second")),
  ]);
  expect(
    outcomes.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(
    outcomes.filter((result) => result.status === "rejected"),
  ).toHaveLength(1);
  expect(["first", "second"]).toContain(
    (await derivativeStorage.read(shared)).toString(),
  );
  expect(await readdir(path.join(root, "derivatives"))).toEqual([shared]);
});

it("removes only the named derivative and tolerates missing files", async () => {
  const first = key();
  const second = key();
  await mediaStorage.put(canonical, Buffer.from("canonical"));
  await derivativeStorage.put(first, Buffer.from("first"));
  await derivativeStorage.put(second, Buffer.from("second"));
  await derivativeStorage.remove(first);
  await derivativeStorage.remove(first);
  expect(await derivativeStorage.exists(first)).toBe(false);
  expect(await derivativeStorage.read(second)).toEqual(Buffer.from("second"));
  expect(await mediaStorage.read(canonical)).toEqual(Buffer.from("canonical"));
});

it("rejects traversal, canonical keys and malformed identities", async () => {
  for (const invalid of ["../outside.webp", canonical, `${key()}/../outside`]) {
    await expect(
      derivativeStorage.put(invalid, Buffer.from("x")),
    ).rejects.toThrow("Invalid derivative storage key");
    await expect(derivativeStorage.exists(invalid)).rejects.toThrow(
      "Invalid derivative storage key",
    );
    await expect(derivativeStorage.remove(invalid)).rejects.toThrow(
      "Invalid derivative storage key",
    );
    expect(() => derivativeStorage.read(invalid)).toThrow(
      "Invalid derivative storage key",
    );
  }

  expect(() =>
    createDerivativeKey("../asset", canonical, "thumbnail", 1),
  ).toThrow("Invalid derivative identity");
  expect(() =>
    createDerivativeKey("asset", "../source.png", "thumbnail", 1),
  ).toThrow("Invalid derivative identity");
  expect(() => createDerivativeKey("asset", canonical, "unknown", 1)).toThrow(
    "Invalid derivative identity",
  );
  expect(() => createDerivativeKey("asset", canonical, "thumbnail", 0)).toThrow(
    "Invalid derivative identity",
  );
});
