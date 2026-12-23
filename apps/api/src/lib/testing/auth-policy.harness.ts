import { vi } from "vitest";

const doubles = vi.hoisted(() => ({
  db: {
    User: [] as Record<string, unknown>[],
    Account: [] as Record<string, unknown>[],
    Session: [] as Record<string, unknown>[],
    verification: [] as Record<string, unknown>[],
  },
  prisma: {
    oAuthProvider: { findMany: vi.fn(), upsert: vi.fn() },
    role: { findUniqueOrThrow: vi.fn(), upsert: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn(), upsert: vi.fn() },
    account: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    siteSettings: { upsert: vi.fn() },
    page: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  },
  requestHeaders: vi.fn(),
}));

export const db = doubles.db;
export const prisma = doubles.prisma;
export const requestHeaders = doubles.requestHeaders;
