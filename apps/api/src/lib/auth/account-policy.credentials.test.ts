// @vitest-environment node
import bcrypt from "bcryptjs";
import { describe, expect, it, vi } from "vitest";

import { verifyCredentialPassword } from "@/lib/auth/password.server";
import { db, prisma } from "@/lib/testing/auth-policy.harness";
import {
  call,
  registerAuthHarnessHooks,
} from "@/lib/testing/auth-policy.helpers";

import { bootstrapAdmin } from "../../../scripts/admin-bootstrap";

vi.mock("@nextpress/db/src/client", async () => ({
  prisma: (await import("@/lib/testing/auth-policy.harness")).prisma,
}));
vi.mock("@nextpress/db", async () => ({
  prisma: (await import("@/lib/testing/auth-policy.harness")).prisma,
}));
vi.mock("better-auth/adapters/prisma", async () => {
  const { db } = await import("@/lib/testing/auth-policy.harness");
  const { memoryAdapter } = await import("better-auth/adapters/memory");

  return { prismaAdapter: () => memoryAdapter(db) };
});
vi.mock("better-auth/crypto", { spy: true });
vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ id: "test-cookies" }),
}));
vi.mock("next/headers", async () => ({
  headers: (await import("@/lib/testing/auth-policy.harness")).requestHeaders,
}));

registerAuthHarnessHooks();

describe("credential hashing with the installed Better Auth", () => {
  it.each(["fresh", "legacy"])(
    "authenticates the %s bootstrap account through Better Auth after repeated bootstrap",
    async (kind) => {
      const email = "admin@example.com";
      const configuredPassword =
        kind === "legacy" ? "admin123" : "a known local admin passphrase";
      let originalHash: string | undefined;

      if (kind === "legacy") {
        originalHash = await bcrypt.hash(configuredPassword, 4);
        db.User.push({
          id: "bootstrap-admin",
          name: "Admin",
          email,
          emailVerified: true,
        });
        db.Account.push({
          id: "bootstrap-account",
          userId: "bootstrap-admin",
          provider: "credential",
          providerAccountId: email,
          password: originalHash,
        });
        expect(
          (
            await call("/sign-in/email", {
              email,
              password: configuredPassword,
            })
          ).status,
        ).toBe(401);
      }

      prisma.user.findUnique.mockImplementation(
        async () => db.User.find((user) => user.email === email) ?? null,
      );
      prisma.account.findFirst.mockImplementation(
        async () =>
          db.Account.find(
            (account) =>
              account.userId === "bootstrap-admin" &&
              account.provider === "credential",
          ) ?? null,
      );
      prisma.siteSettings.upsert.mockResolvedValue({ id: "default" });
      prisma.role.findUniqueOrThrow.mockResolvedValue({ id: "admin-role" });
      prisma.user.upsert.mockImplementation(async () => {
        if (!db.User.length) {
          db.User.push({
            id: "bootstrap-admin",
            name: "Admin",
            email,
            emailVerified: true,
          });
        }

        return { id: "bootstrap-admin", email };
      });
      prisma.account.create.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => {
          db.Account.push({ id: "bootstrap-account", ...data });
        },
      );
      prisma.account.update.mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(db.Account[0], data);
        },
      );
      const environment = {
        NODE_ENV: "development",
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: configuredPassword,
      } satisfies NodeJS.ProcessEnv;
      await bootstrapAdmin(environment);
      const storedHash = db.Account[0]?.password;
      await bootstrapAdmin(environment);
      expect(db.Account[0]).toMatchObject({
        providerAccountId: "bootstrap-admin",
        password: storedHash,
      });

      if (originalHash) {
        expect(storedHash).toBe(originalHash);
      }

      expect(
        (await call("/sign-in/email", { email, password: configuredPassword }))
          .status,
      ).toBe(200);
      expect(
        (
          await call("/sign-in/email", {
            email,
            password: "incorrect password",
          })
        ).status,
      ).toBe(401);
    },
  );

  it("keeps bounded legacy bcrypt credentials usable without accepting truncated suffixes", async () => {
    const hash = await bcrypt.hash("legacy password", 4);
    db.User.push({
      id: "legacy",
      name: "Legacy",
      email: "legacy@example.com",
      emailVerified: false,
    });
    db.Account.push({
      id: "legacy-account",
      userId: "legacy",
      provider: "credential",
      providerAccountId: "legacy",
      password: hash,
    });
    expect(
      (
        await call("/sign-in/email", {
          email: "legacy@example.com",
          password: "legacy password",
        })
      ).status,
    ).toBe(200);
    expect(
      await verifyCredentialPassword({ hash, password: "legacy password" }),
    ).toBe(true);
    expect(
      await verifyCredentialPassword({ hash, password: "incorrect password" }),
    ).toBe(false);
    const unicode = "界".repeat(24);
    const unicodeHash = await bcrypt.hash(unicode, 4);
    expect(
      await verifyCredentialPassword({ hash: unicodeHash, password: unicode }),
    ).toBe(true);
    expect(
      await verifyCredentialPassword({
        hash: unicodeHash,
        password: unicode + "a",
      }),
    ).toBe(false);
    expect(
      await verifyCredentialPassword({
        hash: unicodeHash,
        password: "a".repeat(129),
      }),
    ).toBe(false);
  });
});
