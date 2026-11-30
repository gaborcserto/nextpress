import { describe, expect, it } from "vitest";

import {
  encodeMediaVariantBackfillCursor,
  parseMediaVariantBackfillArgs,
} from "./media-variant-backfill-options";

const target = [
  "--target-database=nextpress_phase1_verify_123",
  "--target-cluster=123456",
];

describe("media variant backfill options", () => {
  it("requires explicit database and cluster confirmation", () => {
    expect(() => parseMediaVariantBackfillArgs([])).toThrow(
      "Explicit database and cluster confirmation required",
    );
    expect(() =>
      parseMediaVariantBackfillArgs(["--target-database=nextpress_dev_api"]),
    ).toThrow("Explicit database and cluster confirmation required");
  });

  it("rejects duplicate, unknown, and malformed bounded options", () => {
    for (const args of [
      [...target, "--batch-size=10", "--batch-size=20"],
      [...target, "--all=true"],
      [...target, "--batch-size=0"],
      [...target, "--cursor=not-valid!"],
    ]) {
      expect(() => parseMediaVariantBackfillArgs(args)).toThrow();
    }
  });

  it("parses execution bounds and opaque resumable cursors", () => {
    const cursor = "media_01ARZ3NDEKTSV4RRFFQ69G5FAV";
    const parsed = parseMediaVariantBackfillArgs([
      ...target,
      "--batch-size=12",
      "--max-items=80",
      `--cursor=${encodeMediaVariantBackfillCursor(cursor)}`,
    ]);

    expect(parsed).toEqual({
      targetDatabase: "nextpress_phase1_verify_123",
      targetCluster: "123456",
      batchSize: 12,
      maxItems: 80,
      cursor,
    });
  });
});
