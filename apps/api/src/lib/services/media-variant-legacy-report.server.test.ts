import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ attempt: vi.fn(), reference: vi.fn() }));

vi.mock("@nextpress/db/src/client", () => ({
  prisma: {
    mediaVariantAttemptFile: { findUnique: mocks.attempt },
    mediaVariant: { findUnique: mocks.reference },
  },
}));

import { createDerivativeKey } from "./media-storage.server";
import {
  reportLegacyDerivativeCandidates,
  scanLegacyDerivativeCandidates,
} from "./media-variant-legacy-report.server";

const mediaId = "11111111-1111-4111-8111-111111111111";
const sourceKey = "22222222-2222-4222-8222-222222222222.png";
const derivativeKey = createDerivativeKey(mediaId, sourceKey, "thumbnail", 1);
const temporaryName = `.${derivativeKey}.tmp`;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.attempt.mockResolvedValue(null);
  mocks.reference.mockResolvedValue(null);
});

it("reports unregistered output and temporary candidates for recovery", async () => {
  const result = await reportLegacyDerivativeCandidates([
    derivativeKey,
    temporaryName,
    ".old.tmp",
  ]);

  expect(result).toEqual([
    { name: derivativeKey, status: "legacy" },
    { name: temporaryName, status: "legacy" },
    { name: ".old.tmp", status: "legacy" },
  ]);
});

it("distinguishes registered and referenced keys and reports uncertain database state", async () => {
  mocks.attempt.mockResolvedValueOnce({ key: derivativeKey });
  mocks.reference
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ key: derivativeKey })
    .mockRejectedValueOnce(new Error("unavailable"));

  const result = await reportLegacyDerivativeCandidates([
    derivativeKey,
    derivativeKey,
    derivativeKey,
  ]);

  expect(result).toEqual([
    { name: derivativeKey, status: "registered" },
    { name: derivativeKey, status: "referenced" },
    { name: derivativeKey, status: "database_error" },
  ]);
});

it("rejects traversal and oversized batches", async () => {
  await expect(reportLegacyDerivativeCandidates(["../file"])).rejects.toThrow();
  await expect(
    reportLegacyDerivativeCandidates(Array(201).fill("file")),
  ).rejects.toThrow(RangeError);
});

it("does not call an unfamiliar legacy name unreferenced when the database is unavailable", async () => {
  mocks.reference.mockRejectedValueOnce(new Error("unavailable"));

  expect(await reportLegacyDerivativeCandidates(["old.webp"])).toEqual([
    { name: "old.webp", status: "database_error" },
  ]);
});

it("streams bounded inventory batches without changing candidate files", async () => {
  const root = await mkdtemp(
    path.join(tmpdir(), "nextpress-legacy-inventory-"),
  );
  vi.stubEnv("MEDIA_STORAGE_ROOT", root);

  try {
    const directory = path.join(root, "derivatives");
    await mkdir(directory);
    await writeFile(path.join(directory, temporaryName), "temporary");
    await writeFile(path.join(directory, "unregistered.webp"), "output");
    await mkdir(path.join(directory, "nested"));

    const pages = [];

    for await (const page of scanLegacyDerivativeCandidates(1)) {
      pages.push(page);
    }

    expect(pages).toHaveLength(3);
    expect(
      pages
        .flat()
        .map((item) => item.name)
        .sort(),
    ).toEqual([temporaryName, "nested", "unregistered.webp"]);
    expect(pages.flat().every((item) => item.status === "legacy")).toBe(true);
    expect(await readFile(path.join(directory, temporaryName), "utf8")).toBe(
      "temporary",
    );
    expect(
      await readFile(path.join(directory, "unregistered.webp"), "utf8"),
    ).toBe("output");
  } finally {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});
