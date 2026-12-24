// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    page: { findFirst: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@nextpress/db", () => ({ prisma }));

import { ensureSystemHomepage } from "./system-homepage";

beforeEach(() => {
  vi.resetAllMocks();
  prisma.page.findUnique.mockResolvedValue(null);
});

describe("ensureSystemHomepage", () => {
  it("returns the existing Homepage without creating another", async () => {
    prisma.page.findFirst.mockResolvedValue({ id: "home-1" });

    await expect(ensureSystemHomepage()).resolves.toBe("home-1");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("resolves a losing concurrent insert to the Homepage another run created", async () => {
    prisma.page.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "winner" });
    prisma.$transaction.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );

    await expect(ensureSystemHomepage()).resolves.toBe("winner");
  });

  it("rethrows an insert failure when no Homepage exists afterwards", async () => {
    prisma.page.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockRejectedValue(new Error("connection lost"));

    await expect(ensureSystemHomepage()).rejects.toThrow("connection lost");
  });
});
