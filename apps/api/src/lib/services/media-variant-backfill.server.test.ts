import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  generate: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: { media: { findMany: mocks.findMany } },
}));
vi.mock("./media-variant-lifecycle.server", () => ({
  generateMediaVariants: mocks.generate,
}));

import { runMediaVariantBackfill } from "./media-variant-backfill.server";

const image = (id: string) => ({
  id,
  key: `${id}.png`,
  mime: "image/png",
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findMany.mockResolvedValue([]);
  mocks.generate.mockResolvedValue({ status: "complete", items: [] });
});

describe("media variant backfill", () => {
  it("uses bounded keyset pages and resumes after the last scanned row", async () => {
    const records = [image("media-a"), image("media-b"), image("media-c")];
    mocks.findMany
      .mockResolvedValueOnce(records)
      .mockResolvedValueOnce([records[2]]);

    const first = await runMediaVariantBackfill({
      batchSize: 2,
      maxItems: 2,
    });

    expect(first).toMatchObject({
      status: "limited",
      scanned: 2,
      counts: { successful: 2 },
      nextCursor: "media-b",
    });
    expect(mocks.findMany).toHaveBeenNthCalledWith(1, {
      where: undefined,
      orderBy: { id: "asc" },
      take: 3,
      select: { id: true, key: true, mime: true },
    });

    const resumed = await runMediaVariantBackfill({
      batchSize: 2,
      maxItems: 2,
      cursor: first.nextCursor ?? undefined,
    });

    expect(resumed).toMatchObject({
      status: "complete",
      scanned: 1,
      counts: { successful: 1 },
      nextCursor: null,
    });
    expect(mocks.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: { gt: "media-b" } },
        take: 3,
      }),
    );
    expect(mocks.generate.mock.calls.map(([id]) => id)).toEqual([
      "media-a",
      "media-b",
      "media-c",
    ]);
  });

  it("skips non-images and classifies permanent, retryable, and unexpected outcomes", async () => {
    mocks.findMany.mockResolvedValue([
      image("media-a"),
      { id: "media-b", key: "document.pdf", mime: "application/pdf" },
      image("media-c"),
      image("media-d"),
      image("media-e"),
    ]);
    mocks.generate
      .mockResolvedValueOnce({ status: "busy", items: [] })
      .mockResolvedValueOnce({ status: "invalid_source", items: [] })
      .mockResolvedValueOnce({ status: "partial", items: [] })
      .mockRejectedValueOnce(new Error("private diagnostic"));

    const result = await runMediaVariantBackfill({
      batchSize: 5,
      maxItems: 5,
    });

    expect(result).toMatchObject({
      status: "complete",
      scanned: 5,
      counts: {
        successful: 0,
        skipped: 1,
        retryable: 2,
        unsupported: 1,
        failed: 1,
      },
      nextCursor: null,
    });
    expect(mocks.generate).toHaveBeenCalledTimes(4);
    expect(result.retryCursor).toBeNull();
    expect(JSON.stringify(result)).not.toContain("private diagnostic");
  });

  it("returns an interruption cursor after the last fully processed row", async () => {
    mocks.findMany.mockResolvedValue([
      image("media-a"),
      image("media-b"),
      image("media-c"),
    ]);
    let stop = false;

    const result = await runMediaVariantBackfill({
      batchSize: 3,
      maxItems: 10,
      shouldStop: () => stop,
      onProgress: () => {
        stop = true;
      },
    });

    expect(result).toMatchObject({
      status: "interrupted",
      scanned: 1,
      counts: { successful: 1 },
      nextCursor: "media-a",
    });
    expect(mocks.generate).toHaveBeenCalledOnce();
  });

  it("keeps a retryable database cursor and validates execution bounds", async () => {
    mocks.findMany.mockRejectedValue(new Error("database credentials"));

    await expect(
      runMediaVariantBackfill({ cursor: "bad cursor" }),
    ).rejects.toThrow("Invalid media backfill cursor");
    await expect(runMediaVariantBackfill({ batchSize: 101 })).rejects.toThrow(
      "Invalid media backfill batch size",
    );
    await expect(runMediaVariantBackfill({ maxItems: 251 })).rejects.toThrow(
      "Invalid media backfill execution limit",
    );
    await expect(
      runMediaVariantBackfill({ cursor: "media-a" }),
    ).resolves.toMatchObject({
      status: "database_error",
      scanned: 0,
      nextCursor: "media-a",
    });
  });

  it("preserves the earliest retry cursor when a later page query fails", async () => {
    mocks.findMany
      .mockResolvedValueOnce([image("media-a"), image("media-b")])
      .mockRejectedValueOnce(new Error("unavailable"));
    mocks.generate.mockResolvedValueOnce({ status: "busy", items: [] });

    const result = await runMediaVariantBackfill({
      cursor: "media-start",
      batchSize: 1,
      maxItems: 2,
    });

    expect(result).toMatchObject({
      status: "database_error",
      scanned: 1,
      nextCursor: "media-a",
      retryCursor: "media-start",
      counts: { retryable: 1 },
    });
  });
});
