// @vitest-environment node
import * as credentialCrypto from "better-auth/crypto";
import { describe, expect, it, vi } from "vitest";

import { POST as authRoute } from "@/app/api/auth/[...all]/route";
import { getAuth } from "@/lib/auth/auth-server";
import { verifyCredentialPassword } from "@/lib/auth/password.server";
import { db } from "@/lib/testing/auth-policy.harness";
import {
  password,
  origin,
  sessionRequest,
  signIn,
  registeredAuth,
  registeredAuthWithFastPasswords,
  registerAuthHarnessHooks,
} from "@/lib/testing/auth-policy.helpers";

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

describe("authentication abuse boundaries with the installed Better Auth", () => {
  it("throttles normalized failed credentials without revealing account existence, then expires", async () => {
    const { auth, verify } = await registeredAuthWithFastPasswords();
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now());
    const start = Date.now();
    let failure: unknown;

    for (let i = 0; i < 5; i++) {
      const known = await sessionRequest(auth, "/sign-in/email", {
        email: i % 2 ? " USER@Example.com " : "user@example.com",
        password: "wrong password",
      });

      const missing = await sessionRequest(auth, "/sign-in/email", {
        email: i % 2 ? " MISSING@Example.com " : "missing@example.com",
        password: "wrong password",
      });
      expect(known.status).toBe(401);
      failure = await known.json();
      expect(await missing.json()).toEqual(failure);
    }

    expect(verify).toHaveBeenCalledTimes(5);
    const throttled = await sessionRequest(auth, "/sign-in/email", {
      email: "user@example.com",
      password,
    });

    const missing = await sessionRequest(auth, "/sign-in/email", {
      email: "missing@example.com",
      password,
    });
    expect(throttled.status).toBe(429);
    expect(missing.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBe("60");
    expect(await throttled.json()).toEqual(await missing.json());
    expect(verify).toHaveBeenCalledTimes(5);
    now.mockReturnValue(start + 59_001);
    const stillBlocked = await sessionRequest(auth, "/sign-in/email", {
      email: "user@example.com",
      password,
    });
    expect(stillBlocked.status).toBe(429);
    expect(stillBlocked.headers.get("retry-after")).toBe("1");
    now.mockReturnValue(start + 60_000);
    expect(
      (
        await sessionRequest(auth, "/sign-in/email", {
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(200);
  });

  it("resets only the successful account and leaves unrelated accounts available", async () => {
    const { auth } = await registeredAuthWithFastPasswords();

    for (let i = 0; i < 4; i++) {
      await sessionRequest(auth, "/sign-in/email", {
        email: "user@example.com",
        password: "wrong",
      });
    }

    expect(
      (
        await sessionRequest(auth, "/sign-in/email", {
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(200);

    for (let i = 0; i < 5; i++) {
      expect(
        (
          await sessionRequest(auth, "/sign-in/email", {
            email: "user@example.com",
            password: "wrong",
          })
        ).status,
      ).toBe(401);
    }

    expect(
      (
        await sessionRequest(auth, "/sign-in/email", {
          email: "user@example.com",
          password,
        })
      ).status,
    ).toBe(429);

    const unrelated = await sessionRequest(auth, "/sign-in/email", {
      email: "different@example.com",
      password,
    });
    expect(unrelated.status).toBe(401);
  });

  it("reserves parallel guesses before password verification starts", async () => {
    const auth = await registeredAuth();

    let release = () => {};
    const passwordGate = new Promise<void>((resolve) => {
      release = resolve;
    });

    let signalReserved = () => {};
    const attemptsReserved = new Promise<void>((resolve) => {
      signalReserved = resolve;
    });
    // Admit the five account attempts before starting real password work, so
    // completion speed cannot affect the four-slot concurrency assertion.
    const verify = vi
      .spyOn((await auth.$context).password, "verify")
      .mockImplementation(async (input) => {
        if (verify.mock.calls.length === 5) {
          signalReserved();
        }

        await passwordGate;

        return verifyCredentialPassword(input);
      });
    const requests = Array.from({ length: 12 }, () =>
      sessionRequest(auth, "/sign-in/email", {
        email: "user@example.com",
        password: "wrong",
      }),
    );

    try {
      await attemptsReserved;
    } finally {
      release();
    }

    const responses = await Promise.all(requests);
    expect(
      responses.filter((response) => response.status === 401),
    ).toHaveLength(4);
    expect(
      responses.filter((response) => response.status === 429),
    ).toHaveLength(8);
    expect(verify).toHaveBeenCalledTimes(5);
  });

  it("covers direct server API guesses and rejects malformed bodies before hashing", async () => {
    const auth = await getAuth();
    const hash = vi.spyOn((await auth.$context).password, "hash");

    for (let i = 0; i < 5; i++) {
      await expect(
        auth.api.signInEmail({ body: { email: "bad-email", password } }),
      ).rejects.toMatchObject({ statusCode: 400 });
    }

    await expect(
      auth.api.signInEmail({ body: { email: "other-invalid", password } }),
    ).rejects.toMatchObject({ statusCode: 429 });
    expect(hash).not.toHaveBeenCalled();
  });

  it("admits a valid HTTP sign-in after 60 sequential failures across accounts", async () => {
    const auth = await registeredAuth();
    vi.mocked(credentialCrypto.hashPassword).mockResolvedValue("test-hash");

    for (let i = 0; i < 60; i++) {
      const response = await authRoute(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            origin,
            "content-type": "application/json",
            "x-forwarded-for": `192.0.2.${i}`,
            "x-real-ip": `192.0.2.${i}`,
            forwarded: `for=192.0.2.${i}`,
          },
          body: JSON.stringify({ email: `missing${i}@example.com`, password }),
        }),
      );
      expect(response.status).toBe(401);
    }

    const response = await authRoute(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email: "user@example.com", password }),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).not.toHaveLength(0);
    expect(db.Session).toHaveLength(1);
    expect(auth.options.advanced?.ipAddress?.disableIpTracking).toBe(true);
    expect(auth.options.rateLimit?.enabled).toBe(false);
  });

  it("holds capacity across HTTP cancellation and rejects both known and missing accounts while full", async () => {
    const auth = await registeredAuth();
    const cancelled = new AbortController();

    let signalStarted = () => {};
    const started = new Promise<void>((resolve) => {
      signalStarted = resolve;
    });

    let finishHashing = () => {};
    const finished = new Promise<string>((resolve) => {
      finishHashing = () => resolve("unused-dummy-hash");
    });

    const hash = vi
      .mocked(credentialCrypto.hashPassword)
      .mockClear()
      .mockImplementation(() => {
        if (hash.mock.calls.length === 4) {
          signalStarted();
        }

        return finished;
      });
    const first = authRoute(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        signal: cancelled.signal,
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email: "cancelled@example.com", password }),
      }),
    );
    const others = Array.from({ length: 3 }, (_, index) =>
      sessionRequest(auth, "/sign-in/email", {
        email: `busy${index}@example.com`,
        password,
      }),
    );

    try {
      await started;
      cancelled.abort();

      const known = await sessionRequest(auth, "/sign-in/email", {
        email: "user@example.com",
        password,
      });

      const missing = await sessionRequest(auth, "/sign-in/email", {
        email: "missing@example.com",
        password,
      });

      expect(known.status).toBe(429);
      expect(missing.status).toBe(429);
      expect(known.headers.get("retry-after")).toBeNull();
      expect(await known.json()).toEqual(await missing.json());
      await expect(
        auth.api.signInEmail({
          body: { email: "internal@example.com", password },
        }),
      ).rejects.toMatchObject({ statusCode: 429 });
      expect(hash).toHaveBeenCalledTimes(4);
    } finally {
      finishHashing();
      await Promise.all([first, ...others]);
    }

    expect((await signIn(auth)).response.status).toBe(200);
  });
});
