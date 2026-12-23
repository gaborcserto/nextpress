// @vitest-environment node
import { expect, it, vi } from "vitest";

import { PUT as putAppearance } from "@/app/api/admin/settings/appearance/route";
import { prisma, requestHeaders } from "@/lib/testing/auth-policy.harness";
import {
  origin,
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

it("protects appearance writes with real session, ADMIN, Origin and JSON gates", async () => {
  const auth = await registeredAuth();
  const { cookie } = await signIn(auth);
  const appearance = {
    websiteTemplate: "magazine",
    templateSettings: {
      minimal: {
        accent: "burnt-orange",
        showSidebar: true,
      },
      magazine: {
        accent: "blue",
        showSidebar: true,
      },
    },
    colorMode: "dark",
  };

  const request = (requestOrigin = origin) =>
    new Request(`${origin}/api/admin/settings/appearance`, {
      method: "PUT",
      headers: { origin: requestOrigin, "content-type": "application/json" },
      body: JSON.stringify(appearance),
    });
  expect((await putAppearance(request(), { params: {} })).status).toBe(401);
  requestHeaders.mockResolvedValue(new Headers({ cookie }));
  prisma.user.findUnique.mockResolvedValue({
    roleId: "editor-role",
    role: { name: "EDITOR" },
  });
  expect((await putAppearance(request(), { params: {} })).status).toBe(403);
  prisma.user.findUnique.mockResolvedValue({
    roleId: "admin-role",
    role: { name: "ADMIN" },
  });
  expect(
    (await putAppearance(request("https://untrusted.test"), { params: {} }))
      .status,
  ).toBe(403);
  expect(prisma.siteSettings.upsert).not.toHaveBeenCalled();
  prisma.siteSettings.upsert.mockResolvedValue(appearance);
  expect((await putAppearance(request(), { params: {} })).status).toBe(200);
});
