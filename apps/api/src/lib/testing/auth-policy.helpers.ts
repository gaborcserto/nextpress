import * as credentialCrypto from "better-auth/crypto";
import { afterEach, beforeEach, expect, vi } from "vitest";

import { getAuth, type AppAuth } from "@/lib/auth/auth-server";
import {
  accountAttempts,
  actionLimits,
  authBudgets,
} from "@/lib/security/rate-limit.server";

import { db, prisma, requestHeaders } from "./auth-policy.harness";

export const password = "a long passphrase";
export const origin = "http://localhost:49101";

export async function call(path: string, body: unknown) {
  const auth = await getAuth();

  return auth.handler(
    new Request(`${origin}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    }),
  );
}

export async function sessionRequest(
  auth: AppAuth,
  path: string,
  body: unknown = {},
  options: { cookie?: string; requestOrigin?: string } = {},
) {
  const { cookie, requestOrigin = origin } = options;

  return auth.handler(
    new Request(`${requestOrigin}/api/auth${path}`, {
      method: "POST",
      headers: {
        origin: requestOrigin,
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

export async function signIn(
  auth: AppAuth,
  cookie?: string,
  requestOrigin = origin,
) {
  const response = await sessionRequest(
    auth,
    "/sign-in/email",
    { email: "user@example.com", password },
    { cookie: cookie, requestOrigin: requestOrigin },
  );
  expect(response.status).toBe(200);
  const name = (await auth.$context).authCookies.sessionToken.name;
  const value = response.headers
    .getSetCookie()
    .find((entry) => entry.startsWith(`${name}=`));

  if (!value) {
    throw new Error("Missing session cookie");
  }

  const body: unknown = await response.json();

  if (
    typeof body !== "object" ||
    body === null ||
    !("token" in body) ||
    typeof body.token !== "string"
  ) {
    throw new Error("Missing session token");
  }

  return { response, cookie: value.split(";", 1)[0], token: body.token };
}

export async function registeredAuth() {
  const auth = await getAuth();
  expect(
    (
      await sessionRequest(auth, "/sign-up/email", {
        name: "User",
        email: "user@example.com",
        password,
      })
    ).status,
  ).toBe(200);

  return auth;
}

export async function registeredAuthWithFastPasswords() {
  const auth = await getAuth();
  const passwordWork = (await auth.$context).password;
  vi.spyOn(passwordWork, "hash").mockResolvedValue("test-hash");
  const verify = vi
    .spyOn(passwordWork, "verify")
    .mockImplementation(async ({ hash, password: candidate }) => {
      return hash === "test-hash" && candidate === password;
    });
  expect(
    (
      await sessionRequest(auth, "/sign-up/email", {
        name: "User",
        email: "user@example.com",
        password,
      })
    ).status,
  ).toBe(200);

  return { auth, verify };
}

/** Each test starts from empty stores, stubbed auth environment and cleared mocks. */
export function registerAuthHarnessHooks() {
  beforeEach(() => {
    accountAttempts.clear();
    actionLimits.clear();
    authBudgets.clear();
    vi.stubEnv("BETTER_AUTH_URL", origin);
    vi.stubEnv("NEXT_PUBLIC_BETTER_AUTH_URL", "");
    vi.stubEnv("NEXT_PUBLIC_ADMIN_URL", "");
    vi.stubEnv(
      "BETTER_AUTH_SECRET",
      "test-only-auth-secret-with-at-least-32-characters",
    );

    for (const rows of Object.values(db)) {
      rows.length = 0;
    }

    vi.clearAllMocks();
    prisma.oAuthProvider.findMany.mockResolvedValue([]);
    prisma.role.findUniqueOrThrow.mockResolvedValue({ id: "subscriber-role" });
    requestHeaders.mockResolvedValue(new Headers());
  });
  afterEach(() => {
    vi.mocked(credentialCrypto.hashPassword).mockReset();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
}
