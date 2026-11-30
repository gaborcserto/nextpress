import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  transaction: vi.fn(),
  query: vi.fn(),
  findVariant: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: {
    mediaVariantAttemptFile: { findMany: mocks.findMany },
    $transaction: mocks.transaction,
  },
}));

import { createDerivativeKey, derivativeStorage } from "./media-storage.server";
import { reconcileVariantAttempts } from "./media-variant-reconciliation.server";

let root: string;
const mediaId = "11111111-1111-4111-8111-111111111111";
const source = "22222222-2222-4222-8222-222222222222.png";

beforeEach(async () => {
  vi.resetAllMocks();
  mocks.query.mockResolvedValue([]);
  mocks.findVariant.mockResolvedValue(null);
  mocks.transaction.mockImplementation((callback) =>
    callback({
      $queryRaw: mocks.query,
      mediaVariant: { findUnique: mocks.findVariant },
    }),
  );

  root = await mkdtemp(path.join(tmpdir(), "nextpress-reconciliation-"));
  vi.stubEnv("MEDIA_STORAGE_ROOT", root);
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

it("retries cleanup of registered files including a late stale write", async () => {
  const key = createDerivativeKey(mediaId, source, "thumbnail", 1);
  const temporary = path.join(root, "derivatives", `.${key}.tmp`);

  mocks.findMany.mockResolvedValue([{ key, mediaId, token: "expired" }]);

  await derivativeStorage.put(key, Buffer.from("first"));
  await writeFile(temporary, "unfinished");

  const firstPass = await reconcileVariantAttempts();

  expect(firstPass.items[0].status).toBe("cleaned");
  expect(await derivativeStorage.exists(key)).toBe(false);
  await expect(readFile(temporary)).rejects.toMatchObject({ code: "ENOENT" });

  await derivativeStorage.put(key, Buffer.from("late"));
  const laterPass = await reconcileVariantAttempts();

  expect(laterPass.items[0].status).toBe("cleaned");
  expect(await derivativeStorage.exists(key)).toBe(false);
});

it("preserves active and referenced outputs", async () => {
  const active = createDerivativeKey(mediaId, source, "thumbnail", 1);
  const referenced = createDerivativeKey(mediaId, source, "small", 1);

  mocks.findMany.mockResolvedValue([
    { key: active, mediaId, token: "active" },
    { key: referenced, mediaId, token: "released" },
  ]);
  mocks.query
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ token: "active" }]);
  mocks.findVariant.mockResolvedValue({ key: referenced });

  await derivativeStorage.put(active, Buffer.from("active"));
  await derivativeStorage.put(referenced, Buffer.from("referenced"));

  const result = await reconcileVariantAttempts();

  expect(result.items.map((item) => item.status)).toEqual([
    "active",
    "referenced",
  ]);
  expect(await derivativeStorage.exists(active)).toBe(true);
  expect(await derivativeStorage.exists(referenced)).toBe(true);
});

it("retains files when ownership or reference checks fail and permits retry", async () => {
  const key = createDerivativeKey(mediaId, source, "thumbnail", 1);

  mocks.findMany.mockResolvedValue([{ key, mediaId, token: "unknown" }]);
  mocks.transaction.mockRejectedValueOnce(new Error("unavailable"));

  await derivativeStorage.put(key, Buffer.from("keep"));

  const uncertain = await reconcileVariantAttempts();

  expect(uncertain.items[0].status).toBe("database_error");
  expect(await derivativeStorage.exists(key)).toBe(true);

  const retry = await reconcileVariantAttempts();

  expect(retry.items[0].status).toBe("cleaned");
  expect(await derivativeStorage.exists(key)).toBe(false);
});

it("reports a cleanup failure and retries the registered key on a later pass", async () => {
  const key = createDerivativeKey(mediaId, source, "thumbnail", 1);

  mocks.findMany.mockResolvedValue([{ key, mediaId, token: "expired" }]);
  vi.spyOn(derivativeStorage, "remove").mockRejectedValueOnce(
    new Error("denied"),
  );

  await derivativeStorage.put(key, Buffer.from("output"));

  const failed = await reconcileVariantAttempts();

  expect(failed.items[0].status).toBe("storage_error");
  expect(await derivativeStorage.exists(key)).toBe(true);

  const retry = await reconcileVariantAttempts();

  expect(retry.items[0].status).toBe("cleaned");
  expect(await derivativeStorage.exists(key)).toBe(false);
});

it("reports an unavailable database without touching storage", async () => {
  mocks.findMany.mockRejectedValue(new Error("unavailable"));

  expect(await reconcileVariantAttempts({ cursor: "previous" })).toEqual({
    status: "database_error",
    items: [],
    nextCursor: "previous",
  });
});

it("bounds pages and advances past processed keys", async () => {
  mocks.findMany.mockResolvedValue([
    { key: "a", mediaId, token: "one" },
    { key: "b", mediaId, token: "two" },
  ]);
  mocks.query.mockResolvedValue([{ token: "active" }]);

  const result = await reconcileVariantAttempts({ batchSize: 1, cursor: "0" });

  expect(result.nextCursor).toBe("a");
  expect(mocks.findMany).toHaveBeenCalledWith({
    where: { key: { gt: "0" } },
    orderBy: { key: "asc" },
    take: 2,
    select: { key: true, mediaId: true, token: true },
  });
  await expect(reconcileVariantAttempts({ batchSize: 201 })).rejects.toThrow(
    RangeError,
  );
});
