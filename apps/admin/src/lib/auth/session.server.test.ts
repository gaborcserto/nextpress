// @vitest-environment node
import {
  isServiceUnavailable,
  serviceUnavailableHeader,
} from "@nextpress/shared/service-unavailable";
import { afterEach, expect, it, vi } from "vitest";

const requestHeaders = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ headers: requestHeaders }));
import {
  getOperationalOAuthProviders,
  getSessionWithRole,
} from "./session.server";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("forwards only auth cookies, validates the discovery contract and disables caching", async () => {
  vi.stubEnv("API_INTERNAL_ORIGIN", "http://localhost:49102");
  requestHeaders.mockResolvedValue(
    new Headers({
      cookie:
        "theme=dark; better-auth.session_token=test; __Secure-better-auth.state=state",
    }),
  );
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      user: {
        id: "user",
        name: "User",
        email: null,
        image: null,
        role: "AUTHOR",
      },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await getSessionWithRole()).toEqual({
    user: {
      id: "user",
      name: "User",
      email: null,
      image: null,
      role: "AUTHOR",
    },
  });
  expect(fetcher).toHaveBeenCalledWith(
    "http://localhost:49102/api/discovery/session",
    expect.objectContaining({
      headers: expect.any(Headers),
      cache: "no-store",
      redirect: "error",
    }),
  );
  expect(new Headers(fetcher.mock.lastCall?.[1].headers).get("cookie")).toBe(
    "better-auth.session_token=test; __Secure-better-auth.state=state",
  );
});
it("returns null for an anonymous session", async () => {
  requestHeaders.mockResolvedValue(new Headers());
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ user: null })),
  );
  expect(await getSessionWithRole()).toBeNull();
});
it("does not turn an outage into an anonymous session or provider fallback", async () => {
  requestHeaders.mockResolvedValue(new Headers());
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
  );
  await expect(getSessionWithRole()).rejects.toThrow(
    "API discovery unavailable",
  );
  await expect(getOperationalOAuthProviders()).rejects.toThrow(
    "API discovery unavailable",
  );
});
it("rejects malformed discovery data", async () => {
  requestHeaders.mockResolvedValue(new Headers());
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(Response.json({ user: { id: "user", role: "ROOT" } })),
  );
  await expect(getSessionWithRole()).rejects.toThrow();
});

it("marks connection failures as unavailable and retains the original error", async () => {
  requestHeaders.mockResolvedValue(new Headers());
  const cause = Object.assign(new Error("Connection refused"), {
    code: "ECONNREFUSED",
  });
  const failure = new TypeError("fetch failed", { cause });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(failure));

  const session = getSessionWithRole();
  await expect(session).rejects.toSatisfy(isServiceUnavailable);
  await expect(session).rejects.toMatchObject({ cause: failure });

  const providers = getOperationalOAuthProviders();
  await expect(providers).rejects.toSatisfy(isServiceUnavailable);
  await expect(providers).rejects.toMatchObject({ cause: failure });
});

it("marks a discovery response with a database outage signal as unavailable", async () => {
  requestHeaders.mockResolvedValue(new Headers());
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(null, {
        status: 500,
        headers: { [serviceUnavailableHeader]: "1" },
      }),
    ),
  );

  await expect(getSessionWithRole()).rejects.toSatisfy(isServiceUnavailable);
});
