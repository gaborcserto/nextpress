// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { getAuth, getSessionWithRole, withAuth } from "@/lib/auth/auth-server";
import { db, prisma, requestHeaders } from "@/lib/testing/auth-policy.harness";
import {
  password,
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

describe("session lifecycle with the installed Better Auth", () => {
  it("forwards the request cookie and preserves a session across admin navigation and appearance changes", async () => {
    const auth = await registeredAuth();
    const { cookie, token } = await signIn(auth);
    prisma.user.findUnique.mockResolvedValue({
      roleId: "admin-role",
      role: { name: "ADMIN" },
    });
    const originalExpiry = db.Session[0].expires;

    for (const path of [
      "/admin",
      "/admin/taxonomy",
      "/admin/posts",
      "/admin/taxonomy",
    ]) {
      requestHeaders.mockResolvedValue(
        new Headers({
          cookie: `${cookie}; theme=dark`,
          referer: `${origin}${path}`,
        }),
      );
      expect((await getSessionWithRole())?.user.role).toBe("ADMIN");
    }

    requestHeaders.mockResolvedValue(new Headers({ cookie }));
    expect((await getSessionWithRole())?.user.role).toBe("ADMIN");
    expect(db.Session).toHaveLength(1);
    expect(db.Session[0]).toMatchObject({
      sessionToken: token,
      expires: originalExpiry,
    });
  });

  it("requires the session cookie on each protected request and distinguishes an insufficient role", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    prisma.user.findUnique.mockResolvedValue({
      roleId: "subscriber-role",
      role: { name: "SUBSCRIBER" },
    });
    const handler = vi.fn(() => Response.json({ success: true }));
    const protectedRoute = withAuth(["ADMIN", "EDITOR", "AUTHOR"], handler);
    const request = new Request(`${origin}/api/admin/tags`);
    requestHeaders.mockResolvedValue(new Headers({ cookie }));
    expect((await protectedRoute(request, { params: {} })).status).toBe(403);

    for (const cookieHeader of [
      "theme=dark",
      "better-auth.session_token=invalid",
      "",
    ]) {
      requestHeaders.mockResolvedValue(new Headers({ cookie: cookieHeader }));
      expect(await getSessionWithRole()).toBeNull();
      expect((await protectedRoute(request, { params: {} })).status).toBe(401);
    }

    expect(handler).not.toHaveBeenCalled();
    prisma.user.findUnique.mockResolvedValue({
      roleId: "author-role",
      role: { name: "AUTHOR" },
    });
    requestHeaders.mockResolvedValue(new Headers({ cookie }));
    expect((await protectedRoute(request, { params: {} })).status).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("preserves credential callbacks and library-managed OAuth destination validation", async () => {
    const auth = await registeredAuth();

    const credentials = await sessionRequest(auth, "/sign-in/email", {
      email: "user@example.com",
      password,
      callbackURL: "/admin/profile?source=login",
    });
    expect(credentials.status).toBe(200);
    expect((await credentials.json()).url).toBe("/admin/profile?source=login");

    prisma.oAuthProvider.findMany.mockResolvedValue([
      {
        provider: "google",
        enabled: true,
        clientId: "test-client",
        clientSecret: "test-secret",
      },
    ]);
    const socialAuth = await getAuth();

    for (const callbackURL of ["/admin/profile", `${origin}/admin`]) {
      const response = await sessionRequest(socialAuth, "/sign-in/social", {
        provider: "google",
        callbackURL,
      });
      expect(response.status).toBe(200);
      const providerURL = new URL((await response.json()).url);
      expect(providerURL.origin).toBe("https://accounts.google.com");
      expect(providerURL.searchParams.get("redirect_uri")).toBe(
        `${origin}/api/auth/callback/google`,
      );
      expect(providerURL.searchParams.get("state")).toBeTruthy();
    }

    for (const callbackURL of [
      "//evil.example",
      "https://evil.example/admin",
      "javascript:alert(1)",
    ]) {
      expect(
        (
          await sessionRequest(socialAuth, "/sign-in/social", {
            provider: "google",
            callbackURL,
          })
        ).status,
      ).toBe(403);
    }
  });

  it("sets the effective development cookie attributes and a seven-day lifetime", async () => {
    const auth = await registeredAuth();
    const { response } = await signIn(auth);
    const cookie = response.headers.getSetCookie()[0];
    expect(cookie).toContain("better-auth.session_token=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).not.toMatch(/Secure|Domain=/);
    expect(db.Session).toHaveLength(1);
  });

  it("derives Secure and __Secure- cookie prefixing for production HTTPS", async () => {
    await registeredAuth();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "https://admin.example.com");
    const auth = await getAuth();

    const { response } = await signIn(
      auth,
      undefined,
      "https://admin.example.com",
    );
    const cookie = response.headers.getSetCookie()[0];
    expect(cookie).toContain("__Secure-better-auth.session_token=");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).not.toContain("Domain=");
  });

  it("uses fresh tokens at sign-in instead of adopting an incoming session identifier", async () => {
    const auth = await registeredAuth();

    const first = await signIn(
      auth,
      "better-auth.session_token=attacker-chosen",
    );

    const second = await signIn(auth, first.cookie);
    expect(first.token).not.toBe("attacker-chosen");
    expect(second.token).not.toBe(first.token);
    expect(db.Session).toHaveLength(2);
  });

  it("does not roll expiry after the default update age and rejects expired or invalid sessions", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    const headers = new Headers({ cookie });
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    Object.assign(db.Session[0], {
      expires,
      updatedAt: new Date(Date.now() - 2 * 86400000),
    });
    expect(await auth.api.getSession({ headers })).not.toBeNull();
    expect(db.Session[0].expires).toEqual(expires);
    db.Session[0].expires = new Date(Date.now() - 1000);
    expect(await auth.api.getSession({ headers })).toBeNull();
    expect(
      await auth.api.getSession({
        headers: new Headers({ cookie: "better-auth.session_token=invalid" }),
      }),
    ).toBeNull();
    requestHeaders.mockResolvedValue(headers);
    const protectedRoute = withAuth(["ADMIN"], () =>
      Response.json({ success: true }),
    );
    expect(
      (
        await protectedRoute(
          new Request(`${origin}/api/test`, {
            method: "DELETE",
            headers: { origin },
          }),
          { params: {} },
        )
      ).status,
    ).toBe(401);
  });

  it("honors rememberMe=false with a browser-session cookie and one-day server expiry", async () => {
    const auth = await registeredAuth();

    const response = await sessionRequest(auth, "/sign-in/email", {
      email: "user@example.com",
      password,
      rememberMe: false,
    });
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()[0]).not.toMatch(/Max-Age|Expires=/);
    expect(
      new Date(String(db.Session[0].expires)).getTime() - Date.now(),
    ).toBeCloseTo(86400000, -4);
  });

  it("invalidates the server token and expires the browser cookie on logout", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    prisma.user.findUnique.mockResolvedValue({
      roleId: "admin-role",
      role: { name: "ADMIN" },
    });
    requestHeaders.mockResolvedValue(new Headers({ cookie }));
    const protectedRoute = withAuth(["ADMIN"], () =>
      Response.json({ success: true }),
    );
    const protectedRequest = new Request(`${origin}/api/test`);
    expect(
      (await protectedRoute(protectedRequest, { params: {} })).status,
    ).toBe(200);

    const response = await sessionRequest(
      auth,
      "/sign-out",
      {},
      { cookie: cookie },
    );
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toContainEqual(
      expect.stringContaining("better-auth.session_token=; Max-Age=0"),
    );
    expect(db.Session).toHaveLength(0);
    expect(
      await auth.api.getSession({ headers: new Headers({ cookie }) }),
    ).toBeNull();
    expect(
      (await protectedRoute(protectedRequest, { params: {} })).status,
    ).toBe(401);
  });

  it("reports a failed logout instead of claiming a reusable token was revoked", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    vi.spyOn(
      (await auth.$context).internalAdapter,
      "deleteSession",
    ).mockRejectedValueOnce(new Error("test storage failure"));
    const response = await sessionRequest(
      auth,
      "/sign-out",
      {},
      { cookie: cookie },
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      code: "SESSION_REVOCATION_FAILED",
    });
    expect(db.Session).toHaveLength(1);
  });

  it("uses the same local logout semantics for a session belonging to an OAuth-only account", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    // Seed the account boundary; no provider exchange is simulated here.
    db.Account.splice(0, db.Account.length, {
      id: "google-account",
      userId: db.User[0].id,
      provider: "google",
      providerAccountId: "external-id",
    });
    expect(
      (await sessionRequest(auth, "/sign-out", {}, { cookie: cookie })).status,
    ).toBe(200);
    expect(db.Session).toHaveLength(0);
    expect(
      await auth.api.getSession({ headers: new Headers({ cookie }) }),
    ).toBeNull();
  });

  it("forces password-change revocation even when the client opts out, and rotates the current token", async () => {
    const auth = await registeredAuth();
    const first = await signIn(auth);
    const second = await signIn(auth);

    const response = await sessionRequest(
      auth,
      "/change-password",
      {
        currentPassword: password,
        newPassword: "another long passphrase",
        revokeOtherSessions: false,
      },
      { cookie: first.cookie },
    );
    expect(response.status).toBe(200);
    const replacement = await response.json();
    expect(replacement.token).not.toBe(first.token);
    expect(replacement.token).not.toBe(second.token);
    expect(db.Session).toHaveLength(1);

    for (const { cookie } of [first, second]) {
      expect(
        await auth.api.getSession({ headers: new Headers({ cookie }) }),
      ).toBeNull();
    }

    const cookie = response.headers.getSetCookie()[0].split(";", 1)[0];
    expect(
      await auth.api.getSession({ headers: new Headers({ cookie }) }),
    ).not.toBeNull();
  });

  it("retains old sessions on a failed password change and configures recovery revocation", async () => {
    const auth = await registeredAuth();
    const { cookie } = await signIn(auth);
    expect(
      (
        await sessionRequest(
          auth,
          "/change-password",
          {
            currentPassword: "incorrect password",
            newPassword: "another long passphrase",
          },
          { cookie: cookie },
        )
      ).status,
    ).toBe(400);
    expect(
      await auth.api.getSession({ headers: new Headers({ cookie }) }),
    ).not.toBeNull();
    expect(auth.options.emailAndPassword?.revokeSessionsOnPasswordReset).toBe(
      true,
    );
    expect(
      (
        await sessionRequest(auth, "/reset-password", {
          token: "fake",
          newPassword: password,
        })
      ).status,
    ).toBe(503);
  });
});
