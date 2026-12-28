import { describe, expect, it, vi } from "vitest";

vi.mock("@nextpress/db/src/client", () => ({ prisma: {} }));

import { TaxonomyScopeError, validateTaxonomyIds } from "./tagRepo";

import type { Prisma } from "@nextpress/db/generated/prisma/client";

function taxonomyDb(existing: { id: string }[]) {
  const findMany = vi.fn(async () => existing);

  return {
    db: { taxonomy: { findMany } } as unknown as Pick<
      Prisma.TransactionClient,
      "taxonomy"
    >,
    findMany,
  };
}

describe("taxonomy scope validation", () => {
  it("accepts category IDs only when they name existing categories", async () => {
    const { db, findMany } = taxonomyDb([{ id: "news" }]);

    await expect(
      validateTaxonomyIds(["news"], "CATEGORY", db),
    ).resolves.toBeUndefined();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["news"] }, type: "CATEGORY" },
      }),
    );
  });

  it("rejects a tag ID supplied as a category", async () => {
    const { db } = taxonomyDb([]);

    await expect(validateTaxonomyIds(["tag"], "CATEGORY", db)).rejects.toThrow(
      new TaxonomyScopeError("CATEGORY"),
    );
    await expect(validateTaxonomyIds(["tag"], "CATEGORY", db)).rejects.toThrow(
      "Invalid category IDs",
    );
  });

  it("keeps the tag message when a tag ID is invalid", async () => {
    const { db } = taxonomyDb([]);

    await expect(validateTaxonomyIds(["missing"], "TAG", db)).rejects.toThrow(
      "Invalid tag IDs",
    );
  });
});
