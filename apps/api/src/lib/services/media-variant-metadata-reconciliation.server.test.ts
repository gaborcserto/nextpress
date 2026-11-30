import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  transaction: vi.fn(),
  query: vi.fn(),
  findUnique: vi.fn(),
  deleteMany: vi.fn(),
  exists: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: {
    mediaVariant: { findMany: mocks.findMany },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./media-storage.server", () => ({
  derivativeStorage: { exists: mocks.exists },
}));

import { reconcileVariantMetadata } from "./media-variant-metadata-reconciliation.server";

const row = {
  key: "output",
  mediaId: "media",
  sourceKey: "source",
  version: 1,
};

const reference = (sourceKey: string, version: number) => ({
  ...row,
  sourceKey,
  version,
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findMany.mockResolvedValue([row]);
  mocks.exists.mockResolvedValue(true);
  mocks.query.mockResolvedValueOnce([{ key: "source" }]).mockResolvedValue([]);
  mocks.findUnique.mockResolvedValue(row);
  mocks.deleteMany.mockResolvedValue({ count: 1 });
  mocks.transaction.mockImplementation((callback) =>
    callback({
      $queryRaw: mocks.query,
      mediaVariant: {
        findUnique: mocks.findUnique,
        deleteMany: mocks.deleteMany,
      },
    }),
  );
});

it.each([
  ["missing file", { exists: false, sourceKey: "source", version: 1 }],
  [
    "obsolete configuration",
    { exists: true, sourceKey: "source", version: 99 },
  ],
  ["changed source", { exists: true, sourceKey: "old", version: 1 }],
])("retires metadata for a %s without deleting bytes", async (_name, input) => {
  mocks.exists.mockResolvedValue(input.exists);
  mocks.findUnique.mockResolvedValue(reference(input.sourceKey, input.version));

  const result = await reconcileVariantMetadata();

  expect(result.items).toEqual([{ key: row.key, status: "retired" }]);
  expect(mocks.deleteMany).toHaveBeenCalledWith({
    where: {
      key: row.key,
      mediaId: row.mediaId,
      sourceKey: input.sourceKey,
      version: input.version,
    },
  });
});

it("protects metadata while a generation or repair lease is active", async () => {
  mocks.query
    .mockReset()
    .mockResolvedValueOnce([{ key: "source" }])
    .mockResolvedValueOnce([{ token: "active" }]);

  const result = await reconcileVariantMetadata();

  expect(result.items[0].status).toBe("active");
  expect(mocks.deleteMany).not.toHaveBeenCalled();
});

it("preserves valid metadata and reports uncertain storage without retiring it", async () => {
  const valid = await reconcileVariantMetadata();

  expect(valid.items[0].status).toBe("valid");

  mocks.exists.mockRejectedValueOnce(new Error("unavailable"));
  const unavailable = await reconcileVariantMetadata();

  expect(unavailable.items[0].status).toBe("storage_error");
  expect(mocks.deleteMany).not.toHaveBeenCalled();
});

it("reports an ambiguous transaction without filesystem deletion", async () => {
  mocks.transaction.mockRejectedValueOnce(new Error("lost response"));

  expect((await reconcileVariantMetadata()).items[0].status).toBe(
    "database_error",
  );
});

it("does not report retirement if the conditional deletion loses a race", async () => {
  mocks.exists.mockResolvedValue(false);
  mocks.deleteMany.mockResolvedValue({ count: 0 });

  expect((await reconcileVariantMetadata()).items[0].status).toBe("changed");
});

it("continues metadata pages in key order with a bounded query", async () => {
  mocks.findMany.mockResolvedValue([row, { ...row, key: "next" }]);

  const result = await reconcileVariantMetadata({
    batchSize: 1,
    cursor: "before",
  });

  expect(result.nextCursor).toBe("output");
  expect(mocks.findMany).toHaveBeenCalledWith({
    where: { key: { gt: "before" } },
    orderBy: { key: "asc" },
    take: 2,
    select: { key: true, mediaId: true },
  });
  await expect(reconcileVariantMetadata({ batchSize: 201 })).rejects.toThrow(
    RangeError,
  );
});
