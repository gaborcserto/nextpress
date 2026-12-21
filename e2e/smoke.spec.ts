import { expect, test } from "@playwright/test";

import { signInAdminRequest, signInAsAdmin } from "./admin-session";

// Fast availability checks for every application. Tagged @smoke and run first in
// pull-request and default development runs (see scripts/e2e.mjs groups).
const publicOrigin = "http://localhost:49200";
const apiOrigin = "http://localhost:49202";

test("@smoke administrator signs in and reaches the dashboard", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await expect(
    page.getByRole("heading", { level: 1, name: /^(Good|Welcome)/ }),
  ).toBeVisible();
});

test("@smoke Admin primary navigation opens content, media and settings", async ({
  page,
}) => {
  await signInAsAdmin(page);

  for (const [label, heading] of [
    ["Posts", "Posts"],
    ["Pages", "Pages"],
    ["Media Library", /Media/],
    ["Settings", "Settings"],
  ] as const) {
    await page.getByRole("link", { name: label, exact: true }).first().click();
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
  }
});

test("@smoke public site serves the home page", async ({ request }) => {
  const response = await request.get(`${publicOrigin}/`);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/html");
});

test("@smoke API health endpoint reports ok", async ({ request }) => {
  const response = await request.get(`${apiOrigin}/api/health`);

  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});

test("@smoke authenticated content list responds through the Admin API", async ({
  request,
}) => {
  await signInAdminRequest(request);

  const response = await request.get("/api/post");

  expect(response.status()).toBe(200);
});
