// @vitest-environment node
import bcrypt from "bcryptjs";
import { beforeEach, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    role: { upsert: vi.fn(), findUniqueOrThrow: vi.fn() },
    siteSettings: { upsert: vi.fn() },
    oAuthProvider: { upsert: vi.fn() },
    page: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    pageRevision: { create: vi.fn() },
    $transaction: vi.fn(),
    user: { findUnique: vi.fn(), upsert: vi.fn() },
    account: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  },
}));
vi.mock("@nextpress/db", () => ({ prisma }));

import { verifyCredentialPassword } from "@/lib/auth/password.server";

import { bootstrapAdmin } from "./admin-bootstrap";

const environment = {
  NODE_ENV: "development",
  ADMIN_EMAIL: "admin@example.com",
  ADMIN_PASSWORD: "a known local admin passphrase",
} satisfies NodeJS.ProcessEnv;

beforeEach(() => {
  vi.resetAllMocks();
  prisma.role.findUniqueOrThrow.mockResolvedValue({ id: "admin-role" });
  prisma.siteSettings.upsert.mockResolvedValue({ id: "default" });
  prisma.page.findFirst.mockResolvedValue({ id: "existing-homepage" });
  prisma.$transaction.mockImplementation(
    async (callback: (tx: typeof prisma) => Promise<unknown>) =>
      callback(prisma),
  );
  prisma.page.create.mockResolvedValue({
    id: "new-homepage",
    workingVersion: 0,
  });
  prisma.user.upsert.mockResolvedValue({
    id: "admin-user",
    email: environment.ADMIN_EMAIL,
  });
});

it("creates a user-keyed credential whose configured password passes the login verifier", async () => {
  prisma.user.findUnique.mockResolvedValue(null);
  prisma.account.create.mockImplementation(
    async ({ data }: { data: { password: string } }) => {
      expect(data.password).not.toBe(environment.ADMIN_PASSWORD);
      expect(
        await verifyCredentialPassword({
          hash: data.password,
          password: environment.ADMIN_PASSWORD,
        }),
      ).toBe(true);
      expect(
        await verifyCredentialPassword({
          hash: data.password,
          password: "incorrect password",
        }),
      ).toBe(false);
    },
  );
  expect(await bootstrapAdmin(environment)).toEqual({
    preservedPassword: false,
  });
  expect(prisma.user.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { email: environment.ADMIN_EMAIL },
      create: expect.objectContaining({
        email: environment.ADMIN_EMAIL,
        role: { connect: { id: "admin-role" } },
      }),
    }),
  );
  expect(prisma.account.create).toHaveBeenCalledWith({
    data: {
      userId: "admin-user",
      provider: "credential",
      providerAccountId: "admin-user",
      password: expect.any(String),
    },
  });
});

it("keeps an existing credential password without rewriting the account on repeated runs", async () => {
  const hash = await bcrypt.hash("admin123", 4);
  prisma.user.findUnique.mockResolvedValue({ id: "admin-user" });
  prisma.account.findFirst.mockResolvedValue({
    id: "account",
    password: hash,
  });
  const repeatedEnvironment = { ...environment, ADMIN_PASSWORD: "admin123" };

  for (let run = 0; run < 2; run++) {
    expect(await bootstrapAdmin(repeatedEnvironment)).toEqual({
      preservedPassword: true,
    });
  }

  expect(prisma.account.update).not.toHaveBeenCalled();
  expect(prisma.account.create).not.toHaveBeenCalled();
  expect(await verifyCredentialPassword({ hash, password: "admin123" })).toBe(
    true,
  );
});

it("preserves a changed existing password instead of silently resetting it to ADMIN_PASSWORD", async () => {
  prisma.user.findUnique.mockResolvedValue({ id: "admin-user" });
  prisma.account.findFirst.mockResolvedValue({
    id: "account",
    password: "existing-hash",
  });
  await bootstrapAdmin(environment);
  expect(prisma.account.update).not.toHaveBeenCalled();
});

it("fills a missing password with a valid new credential", async () => {
  prisma.user.findUnique.mockResolvedValue({ id: "admin-user" });
  prisma.account.findFirst.mockResolvedValue({ id: "account", password: null });
  await bootstrapAdmin(environment);
  expect(prisma.account.update).toHaveBeenCalledWith({
    where: { id: "account" },
    data: { password: expect.any(String) },
  });
});

it("creates a published, empty Homepage with its first revision when the installation has none", async () => {
  prisma.user.findUnique.mockResolvedValue(null);
  prisma.page.findFirst.mockResolvedValue(null);
  prisma.page.findUnique.mockResolvedValue(null);
  await bootstrapAdmin(environment);
  expect(prisma.page.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      type: "PAGE",
      layout: "HOME",
      status: "PUBLISHED",
      slug: "home",
      title: "Home",
    }),
    select: { id: true, workingVersion: true },
  });
  expect(prisma.pageRevision.create).toHaveBeenCalledTimes(1);
  expect(prisma.pageRevision.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      pageId: "new-homepage",
      authorId: null,
      layout: "HOME",
      status: "PUBLISHED",
    }),
  });
});

it("reuses the existing Homepage on repeated runs without adding a revision", async () => {
  prisma.user.findUnique.mockResolvedValue({ id: "admin-user" });
  prisma.account.findFirst.mockResolvedValue({ id: "account", password: "h" });
  await bootstrapAdmin(environment);
  expect(prisma.page.create).not.toHaveBeenCalled();
  expect(prisma.pageRevision.create).not.toHaveBeenCalled();
});

it("refuses to create a Homepage when the home slug belongs to another page", async () => {
  prisma.user.findUnique.mockResolvedValue(null);
  prisma.page.findFirst.mockResolvedValue(null);
  prisma.page.findUnique.mockResolvedValue({ id: "about" });
  await expect(bootstrapAdmin(environment)).rejects.toThrow(/slug home/);
  expect(prisma.page.create).not.toHaveBeenCalled();
});

it.each([false, true])(
  "rejects weak new passwords before writes (existing user: %s)",
  async (existing) => {
    prisma.user.findUnique.mockResolvedValue(
      existing ? { id: "admin-user" } : null,
    );
    prisma.account.findFirst.mockResolvedValue({
      id: "account",
      password: null,
    });
    await expect(
      bootstrapAdmin({ ...environment, ADMIN_PASSWORD: "admin123" }),
    ).rejects.toThrow(/at least 15/);
    expect(prisma.role.upsert).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
    expect(prisma.account.create).not.toHaveBeenCalled();
    expect(prisma.account.update).not.toHaveBeenCalled();
  },
);
