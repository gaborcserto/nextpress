// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { POST as authRoute } from "@/app/api/auth/[...all]/route";
import { getAuth } from "@/lib/auth/auth-server";
import { authBudgets } from "@/lib/security/rate-limit.server";
import { db, prisma } from "@/lib/testing/auth-policy.harness";
import {
  password,
  origin,
  call,
  sessionRequest,
  signIn,
  registeredAuth,
  registeredAuthWithFastPasswords,
  registerAuthHarnessHooks,
} from "@/lib/testing/auth-policy.helpers";

import type { BetterAuthOptions } from "better-auth";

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

describe("authentication abuse boundaries with the installed Better Auth (continued)", () => {
  it("throttles repeated signup uniformly, preserving SUBSCRIBER and expiry", async () => {
    const auth = await getAuth();
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now());
    const start = Date.now();

    for (let i = 0; i < 3; i++) {
      expect(
        (
          await sessionRequest(auth, "/sign-up/email", {
            name: "User",
            email: " USER@example.com ",
            password,
          })
        ).status,
      ).toBe(200);
    }

    const blocked = await sessionRequest(auth, "/sign-up/email", {
      name: "User",
      email: "user@example.com",
      password,
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("600");
    expect(db.User).toHaveLength(1);
    expect(db.User[0]).toMatchObject({ roleId: "subscriber-role" });

    for (let i = 0; i < 3; i++) {
      expect(
        (
          await sessionRequest(auth, "/sign-up/email", {
            name: "User",
            email: "missing@example.com",
            password: "short",
          })
        ).status,
      ).toBe(400);
    }

    const invalidBlocked = await sessionRequest(auth, "/sign-up/email", {
      name: "User",
      email: "missing@example.com",
      password,
    });
    expect(invalidBlocked.status).toBe(429);
    expect(await invalidBlocked.json()).toEqual(await blocked.json());
    now.mockReturnValue(start + 600_000);
    expect(
      (
        await sessionRequest(auth, "/sign-up/email", {
          name: "User",
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(200);
  });

  it("bounds signup amplification across different identities before hashing", async () => {
    const auth = await getAuth();
    const hash = vi.spyOn((await auth.$context).password, "hash");

    for (let i = 0; i < 10; i++) {
      expect(
        (
          await sessionRequest(auth, "/sign-up/email", {
            name: "User",
            email: `new${i}@example.com`,
            password: "short",
          })
        ).status,
      ).toBe(400);
    }

    expect(
      (
        await sessionRequest(auth, "/sign-up/email", {
          name: "User",
          email: "new@example.com",
          password,
        })
      ).status,
    ).toBe(429);
    expect(hash).not.toHaveBeenCalled();
    expect(db.User).toHaveLength(0);
  });

  it("shares account limits with password change and server password verification", async () => {
    const { auth } = await registeredAuthWithFastPasswords();
    const { cookie } = await signIn(auth);

    for (let i = 0; i < 5; i++) {
      const response = await sessionRequest(
        auth,
        "/change-password",
        { currentPassword: "wrong", newPassword: "another long passphrase" },
        { cookie: cookie },
      );
      expect(response.status).toBe(400);
    }

    expect(
      (
        await sessionRequest(
          auth,
          "/change-password",
          { currentPassword: password, newPassword: "another long passphrase" },
          { cookie: cookie },
        )
      ).status,
    ).toBe(429);
    await expect(
      auth.api.verifyPassword({
        headers: new Headers({ cookie }),
        body: { password },
      }),
    ).rejects.toMatchObject({ statusCode: 429 });
    expect(
      (
        await sessionRequest(auth, "/sign-in/email", {
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(429);
  });

  it("caps OAuth state initiation and new-account creation", async () => {
    prisma.oAuthProvider.findMany.mockResolvedValue([
      {
        provider: "google",
        enabled: true,
        clientId: "test-client",
        clientSecret: "test-secret",
      },
    ]);
    const auth = await getAuth();

    for (let i = 0; i < 60; i++) {
      authBudgets.consume("oauth-work", 60, 60_000);
    }

    expect(
      (
        await sessionRequest(auth, "/sign-in/social", {
          provider: "google",
          callbackURL: "/admin",
        })
      ).status,
    ).toBe(429);
    expect(db.verification).toHaveLength(0);

    for (let i = 0; i < 30; i++) {
      authBudgets.consume("account-creation", 30, 3_600_000);
    }

    expect(
      (
        await sessionRequest(auth, "/sign-up/email", {
          name: "User",
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(429);
    expect(db.User).toHaveLength(0);
  });

  it("keeps recovery disabled without tokens regardless of exhausted budgets", async () => {
    const auth = await getAuth();

    for (let i = 0; i < 120; i++) {
      authBudgets.consume("auth-ingress", 120, 60_000);
    }

    for (const email of ["user@example.com", "missing@example.com"]) {
      expect(
        (await sessionRequest(auth, "/request-password-reset", { email }))
          .status,
      ).toBe(503);
    }

    expect(db.verification).toHaveLength(0);
  });

  it("keeps shared HTTP ingress protection across callers until the window expires", async () => {
    await registeredAuth();
    const start = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(start);

    for (let i = 0; i < 120; i++) {
      await authRoute(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: "{",
        }),
      );
    }

    const unrelatedLogin = () =>
      authRoute(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            origin,
            "content-type": "application/json",
            "x-forwarded-for": "192.0.2.42",
            "x-real-ip": "192.0.2.42",
            forwarded: "for=192.0.2.42",
            "x-request-id": "untrusted-caller-id",
          },
          body: JSON.stringify({ email: "user@example.com", password }),
        }),
      );
    prisma.oAuthProvider.findMany.mockClear();
    const response = await unrelatedLogin();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(prisma.oAuthProvider.findMany).not.toHaveBeenCalled();

    now.mockReturnValue(start + 60_000);
    expect((await unrelatedLogin()).status).toBe(200);
  });

  it("rejects oversized auth bodies before parsing or querying providers", async () => {
    const response = await authRoute(
      new Request(`${origin}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: "x".repeat(16_385),
      }),
    );
    expect(response.status).toBe(413);
    expect(prisma.oAuthProvider.findMany).not.toHaveBeenCalled();
  });

  it("bounds persisted registration profile fields", async () => {
    for (const fields of [
      { name: "x".repeat(201) },
      { image: "x".repeat(2049) },
    ]) {
      expect(
        (
          await call("/sign-up/email", {
            name: "User",
            email: "user@example.com",
            password,
            ...fields,
          })
        ).status,
      ).toBe(400);
    }

    expect(db.User).toHaveLength(0);
  });

  it("logs authentication failures with bounded generic events and discards sensitive arguments", async () => {
    const auth = await getAuth();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options: BetterAuthOptions = auth.options;
    const log = options.logger?.log;

    if (!log) {
      throw new Error("Missing safe authentication logger");
    }

    for (let i = 0; i < 100; i++) {
      log("error", "OAuth code=secret", {
        password: "secret",
        token: "secret",
      });
    }

    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(warn.mock.calls[0][0])).toMatchObject({
      event: "auth.operation.failed",
      level: "warn",
      outcome: "failure",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret");
  });

  it("limits complete session/account listings while preserving revocation", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    const headers = new Headers({ cookie });

    for (let i = 0; i < 30; i++) {
      await expect(auth.api.listSessions({ headers })).resolves.toHaveLength(1);
    }

    await expect(auth.api.listSessions({ headers })).rejects.toMatchObject({
      statusCode: 429,
    });
    await expect(auth.api.listUserAccounts({ headers })).rejects.toMatchObject({
      statusCode: 429,
    });
    expect(
      (await sessionRequest(auth, "/sign-out", {}, { cookie: cookie })).status,
    ).toBe(200);
    expect(db.Session).toHaveLength(0);
  });

  it("rejects invalid display names and fields outside the profile contract", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);

    for (const body of [
      { name: "   " },
      { name: 123 },
      { name: "Changed", roleId: "admin-role" },
      { name: "Changed", id: "another-user" },
      { name: "Changed", emailVerified: true },
    ]) {
      const response = await sessionRequest(auth, "/update-user", body, {
        cookie: cookie,
      });
      expect(response.status).toBe(400);
      expect(db.User[0]).toMatchObject({
        name: "User",
        roleId: "subscriber-role",
      });
    }

    expect(
      (await sessionRequest(auth, "/update-user", { name: "Changed" })).status,
    ).toBe(401);
    expect(
      (
        await sessionRequest(
          auth,
          "/update-user",
          { name: "Changed" },
          { cookie: cookie, requestOrigin: "https://other.invalid" },
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await sessionRequest(
          auth,
          "/update-user",
          { name: "  Updated  " },
          { cookie: cookie },
        )
      ).status,
    ).toBe(200);
    expect(db.User[0]).toMatchObject({
      name: "Updated",
      roleId: "subscriber-role",
    });
  });

  it("bounds authenticated profile mutations by verified user identity", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);

    for (let i = 0; i < 30; i++) {
      expect(
        (
          await sessionRequest(
            auth,
            "/update-user",
            { name: "Updated" },
            { cookie: cookie },
          )
        ).status,
      ).toBe(200);
    }

    expect(
      (
        await sessionRequest(
          auth,
          "/update-user",
          { name: "Updated again" },
          { cookie: cookie },
        )
      ).status,
    ).toBe(429);
    expect(db.User[0]?.name).toBe("Updated");
  });
});
