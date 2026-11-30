import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: {
    media: { findUnique: vi.fn() },
    mediaVariant: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
  },
  storage: { read: vi.fn(), put: vi.fn(), exists: vi.fn(), remove: vi.fn() },
  process: vi.fn(),
  validate: vi.fn(),
  acquire: vi.fn(),
  register: vi.fn(),
  lock: vi.fn(),
  release: vi.fn(),
}));
vi.mock("@nextpress/db/src/client", () => ({ prisma: mocks.db }));
vi.mock("./media-storage.server", () => ({
  mediaStorage: { readBounded: mocks.storage.read },
  derivativeStorage: mocks.storage,
  createDerivativeKey: () => "attempt-key",
}));
vi.mock("./media-variants.server", () => ({
  ImageVariantError: class ImageVariantError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
  processImageVariants: mocks.process,
}));
vi.mock("./media-variant-validation.server", () => ({
  validateStoredVariant: mocks.validate,
}));
vi.mock("./media-variant-ownership.server", () => ({
  acquireVariantLease: mocks.acquire,
  registerVariantAttemptFile: mocks.register,
  lockVariantLease: mocks.lock,
  releaseVariantLease: mocks.release,
}));

import { generateMediaVariants } from "./media-variant-lifecycle.server";

const sourceKey = "e5ec1005-0000-4000-8000-000000000001.png";
const output = {
  id: "thumbnail",
  status: "generated",
  version: 1,
  data: Buffer.from("variant"),
  width: 160,
  height: 80,
  format: "webp",
  mime: "image/webp",
  size: 7,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.acquire.mockResolvedValue({ status: "acquired", token: "token" });
  mocks.register.mockResolvedValue(true);
  mocks.lock.mockResolvedValue(true);
  mocks.db.media.findUnique.mockResolvedValue({
    key: sourceKey,
    mime: "image/png",
    size: Buffer.byteLength("canonical"),
  });
  mocks.db.mediaVariant.findMany.mockResolvedValue([]);
  mocks.db.$queryRaw.mockResolvedValue([{ key: sourceKey, mime: "image/png" }]);
  mocks.db.$transaction.mockImplementation(async (run) => run(mocks.db));
  mocks.db.mediaVariant.updateMany.mockResolvedValue({ count: 1 });
  mocks.db.mediaVariant.deleteMany.mockResolvedValue({ count: 1 });
  mocks.storage.read.mockResolvedValue(Buffer.from("canonical"));
  mocks.process.mockImplementation(async (_source, _mime, consume) =>
    consume(output),
  );
});

it("publishes bytes before writing metadata", async () => {
  const result = await generateMediaVariants("asset");
  expect(result).toEqual({
    status: "complete",
    items: [{ id: "thumbnail", status: "generated" }],
  });
  expect(mocks.storage.put).toHaveBeenCalledWith("attempt-key", output.data);
  expect(mocks.db.mediaVariant.create).toHaveBeenCalledWith({
    data: {
      mediaId: "asset",
      variant: "thumbnail",
      version: 1,
      sourceKey,
      key: "attempt-key",
      width: 160,
      height: 80,
      format: "webp",
      mime: "image/webp",
      size: 7,
    },
  });
  expect(mocks.storage.put.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.db.mediaVariant.create.mock.invocationCallOrder[0],
  );
  expect(mocks.register.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.storage.put.mock.invocationCallOrder[0],
  );
  expect(mocks.release).toHaveBeenCalledWith("asset", "token");
});

it("does not write a file when its attempt loses ownership", async () => {
  mocks.register.mockResolvedValue(false);

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "source_changed",
    items: [{ reason: "ownership_lost" }],
  });
  expect(mocks.storage.put).not.toHaveBeenCalled();
  expect(mocks.release).toHaveBeenCalledWith("asset", "token");
});

it("reports a competing lease without processing or releasing it", async () => {
  mocks.acquire.mockResolvedValue({ status: "busy" });

  expect(await generateMediaVariants("asset")).toEqual({
    status: "busy",
    items: [],
  });
  expect(mocks.process).not.toHaveBeenCalled();
  expect(mocks.release).not.toHaveBeenCalled();
});

it("does not persist output after the lease is superseded", async () => {
  mocks.lock.mockResolvedValue(false);

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "source_changed",
  });
  expect(mocks.db.mediaVariant.create).not.toHaveBeenCalled();
  expect(mocks.storage.remove).toHaveBeenCalledWith("attempt-key");
});

it("reuses existing files without encoding them", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey, key: "existing" },
  ]);
  mocks.validate.mockResolvedValue("valid");
  await generateMediaVariants("asset");
  expect(mocks.process.mock.calls[0][3].has("thumbnail")).toBe(false);
});

it("retries a derivative with missing bytes", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey, key: "missing" },
  ]);
  mocks.validate.mockResolvedValue("invalid");
  await generateMediaVariants("asset");
  expect(mocks.db.mediaVariant.deleteMany).not.toHaveBeenCalled();
  expect(mocks.db.mediaVariant.updateMany).toHaveBeenCalledOnce();
});

it("preserves existing metadata when replacement storage fails", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey, key: "old" },
  ]);
  mocks.validate.mockResolvedValue("invalid");
  mocks.storage.put.mockRejectedValue(new Error("unavailable"));

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "partial",
    items: [{ reason: "storage_error" }],
  });
  expect(mocks.db.mediaVariant.updateMany).not.toHaveBeenCalled();
  expect(mocks.storage.remove).not.toHaveBeenCalled();
});

it("cleans its replacement when the observed metadata changed", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey, key: "old" },
  ]);
  mocks.validate.mockResolvedValue("invalid");
  mocks.db.mediaVariant.updateMany.mockResolvedValue({ count: 0 });

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "source_changed",
  });
  expect(mocks.storage.remove).toHaveBeenCalledWith("attempt-key");
});

it("does not replace a file after a transient read error", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey, key: "old" },
  ]);
  mocks.validate.mockResolvedValue("storage_error");

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "storage_error",
  });
  expect(mocks.process).not.toHaveBeenCalled();
  expect(mocks.db.mediaVariant.updateMany).not.toHaveBeenCalled();
});

it("preserves potentially committed files after an ambiguous database failure", async () => {
  mocks.db.$transaction.mockRejectedValue(new Error("connection lost"));
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "partial",
    items: [{ reason: "persistence_unknown" }],
  });
  expect(mocks.storage.remove).not.toHaveBeenCalled();
});

it("preserves the file after a duplicate conflict for reference-safe reconciliation", async () => {
  mocks.db.$transaction.mockRejectedValue({ code: "P2002" });
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "partial",
    items: [{ reason: "duplicate" }],
  });
  expect(mocks.storage.remove).not.toHaveBeenCalled();
});

it("does not publish metadata after the source changes", async () => {
  mocks.db.$queryRaw.mockResolvedValue([{ key: "other", mime: "image/png" }]);
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "source_changed",
  });
  expect(mocks.db.mediaVariant.create).not.toHaveBeenCalled();
  expect(mocks.storage.remove).toHaveBeenCalledWith("attempt-key");
});

it("reports missing media and storage failures", async () => {
  mocks.db.media.findUnique.mockResolvedValueOnce(null);
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "missing_media",
  });
  mocks.storage.put.mockRejectedValueOnce(new Error("write failed"));
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "partial",
    items: [{ reason: "storage_error" }],
  });
  expect(mocks.db.mediaVariant.create).not.toHaveBeenCalled();
});

it("recognizes a committed attempt after an uncertain transaction response", async () => {
  mocks.db.$transaction.mockRejectedValue(new Error("connection lost"));
  mocks.db.mediaVariant.findUnique.mockResolvedValue({
    mediaId: "asset",
    variant: "thumbnail",
    version: 1,
    sourceKey,
  });

  expect(await generateMediaVariants("asset")).toEqual({
    status: "complete",
    items: [{ id: "thumbnail", status: "generated" }],
  });
  expect(mocks.storage.remove).not.toHaveBeenCalled();
});

it("retries after a storage failure without disturbing the canonical source", async () => {
  mocks.storage.put.mockRejectedValueOnce(new Error("write failed"));

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "partial",
  });
  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "complete",
  });
  expect(mocks.storage.remove).not.toHaveBeenCalled();
  expect(mocks.db.mediaVariant.create).toHaveBeenCalledOnce();
});

it("replaces current-version metadata tied to a changed canonical source", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey: "previous", key: "old" },
  ]);

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "complete",
  });
  expect(mocks.storage.put).toHaveBeenCalled();
  expect(mocks.db.mediaVariant.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        sourceKey: "previous",
        key: "old",
      }),
    }),
  );
});

it("retires stale metadata when the new canonical satisfies a preset", async () => {
  mocks.db.mediaVariant.findMany.mockResolvedValue([
    { variant: "thumbnail", version: 1, sourceKey: "previous", key: "old" },
  ]);
  mocks.process.mockImplementation(async (_source, _mime, consume) =>
    consume({
      id: "thumbnail",
      status: "skipped",
      reason: "canonical",
    }),
  );
  mocks.db.mediaVariant.deleteMany.mockResolvedValue({ count: 1 });

  expect(await generateMediaVariants("asset")).toMatchObject({
    status: "complete",
    items: [{ id: "thumbnail", status: "skipped" }],
  });
  expect(mocks.db.mediaVariant.deleteMany).toHaveBeenCalledWith({
    where: {
      mediaId: "asset",
      variant: "thumbnail",
      version: 1,
      sourceKey: "previous",
      key: "old",
    },
  });
  expect(mocks.storage.remove).not.toHaveBeenCalled();
});

it("rejects canonical files that exceed or disagree with bounded metadata", async () => {
  mocks.db.media.findUnique.mockResolvedValue({
    key: sourceKey,
    mime: "image/png",
    size: 2,
  });

  expect(await generateMediaVariants("asset")).toEqual({
    status: "invalid_source",
    items: [],
  });
  expect(mocks.process).not.toHaveBeenCalled();
});

it("reports database lookup failure without exposing its details", async () => {
  mocks.db.media.findUnique.mockRejectedValue(new Error("database secret"));

  expect(await generateMediaVariants("asset")).toEqual({
    status: "database_error",
    items: [],
  });
});

it("keeps successful results when another preset fails", async () => {
  mocks.process.mockImplementation(async (_source, _mime, consume) => {
    await consume(output);
    await consume({ id: "small", status: "failed", reason: "processing" });
    await consume({ id: "medium", status: "skipped", reason: "canonical" });
  });

  expect(await generateMediaVariants("asset")).toEqual({
    status: "partial",
    items: [
      { id: "thumbnail", status: "generated" },
      { id: "small", status: "failed", reason: "processing" },
      { id: "medium", status: "skipped", reason: "canonical" },
    ],
  });
  expect(mocks.db.mediaVariant.create).toHaveBeenCalledOnce();
});

it("reports a missing canonical file without creating derivatives", async () => {
  mocks.storage.read.mockRejectedValue({ code: "ENOENT" });

  expect(await generateMediaVariants("asset")).toEqual({
    status: "invalid_source",
    items: [],
  });
  expect(mocks.process).not.toHaveBeenCalled();
});
