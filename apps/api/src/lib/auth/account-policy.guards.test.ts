// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { getAuth, withAuth } from "@/lib/auth/auth-server";
import { db, prisma, requestHeaders } from "@/lib/testing/auth-policy.harness";
import {
  origin,
  sessionRequest,
  signIn,
  registeredAuth,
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

describe("request guards with the installed Better Auth", () => {
  it("keeps Better Auth's own origin and JSON guards active", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);

    for (const requestOrigin of [
      "https://evil.example",
      "http://localhost:3000",
    ]) {
      expect(
        (
          await sessionRequest(
            auth,
            "/sign-out",
            {},
            { cookie: cookie, requestOrigin: requestOrigin },
          )
        ).status,
      ).toBe(403);
    }

    expect(
      (
        await auth.handler(
          new Request(`${origin}/api/auth/sign-out`, {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: "{}",
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await auth.handler(
          new Request(`${origin}/api/auth/sign-out`, {
            method: "POST",
            headers: { cookie, origin, "content-type": "text/plain" },
            body: "{}",
          }),
        )
      ).status,
    ).toBe(415);
    expect(db.Session).toHaveLength(1);
  });

  it("rejects OAuth callbacks without valid library-managed state before creating a session", async () => {
    prisma.oAuthProvider.findMany.mockResolvedValue([
      {
        provider: "google",
        enabled: true,
        clientId: "test-client",
        clientSecret: "test-secret",
      },
    ]);
    const auth = await getAuth();

    const initiation = await sessionRequest(auth, "/sign-in/social", {
      provider: "google",
      callbackURL: `${origin}/admin`,
    });
    expect(initiation.status).toBe(200);
    const state = new URL((await initiation.json()).url).searchParams.get(
      "state",
    );
    expect(state).toBeTruthy();

    for (const query of [
      "code=test",
      `code=test&state=${state}`,
      "code=test&state=forged",
    ]) {
      const response = await auth.handler(
        new Request(`${origin}/api/auth/callback/google?${query}`),
      );
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toMatch(
        /state_(not_found|mismatch)/,
      );
    }

    expect(db.Session).toHaveLength(0);
  });

  it("enforces CSRF before lookup and preserves authentication and role checks for trusted mutations", async () => {
    const handler = vi.fn(() => Response.json({ success: true }));
    const protectedRoute = withAuth(["ADMIN"], handler);

    const req = (originHeader = origin) =>
      new Request(`${origin}/api/test`, {
        method: "POST",
        headers: { origin: originHeader, "content-type": "application/json" },
        body: "{}",
      });
    expect(
      (await protectedRoute(req("https://evil.example"), { params: {} }))
        .status,
    ).toBe(403);
    expect(requestHeaders).not.toHaveBeenCalled();
    expect((await protectedRoute(req(), { params: {} })).status).toBe(401);
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    requestHeaders.mockResolvedValue(new Headers({ cookie }));
    prisma.user.findUnique.mockResolvedValue({
      roleId: "role",
      role: { name: "AUTHOR" },
    });
    expect((await protectedRoute(req(), { params: {} })).status).toBe(403);
    prisma.user.findUnique.mockResolvedValue({
      roleId: "role",
      role: { name: "ADMIN" },
    });
    expect((await protectedRoute(req(), { params: {} })).status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
