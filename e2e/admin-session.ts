import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import path from "node:path";

// Disposable credentials shared by every E2E identity. The runner seeds them into
// the disposable database only (see scripts/e2e.mjs and apps/api/scripts/e2e-identities.ts).
export const adminPassword = "Disposable browser passphrase 2026";

const adminOrigin = "http://localhost:49201";

/**
 * Each spec file owns one administrator, named after the file. Mutation budgets are
 * keyed by user, so a file that shares an identity with another file would draw from
 * the same window. The seeded slug list is every top-level spec file in e2e/.
 */
export function adminEmailForSpec(specFile: string) {
  const slug = path
    .basename(specFile)
    .replace(/\.spec\.ts$/, "")
    .toLowerCase();

  return `e2e-${slug}@example.invalid`;
}

export function currentAdminEmail() {
  return adminEmailForSpec(test.info().file);
}

/** Signs in through the Admin form and waits for the dashboard. */
export async function signInAsAdmin(page: Page, email = currentAdminEmail()) {
  await page.goto(`${adminOrigin}/auth/sign-in`);

  const signInButton = page.getByRole("button", {
    name: "Sign in",
    exact: true,
  });
  await expect(signInButton).toBeVisible();
  await expect(signInButton).toBeEnabled();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await signInButton.click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
}

/** Creates an authenticated API request context for tests that do not need the browser UI. */
export async function signInAdminRequest(
  request: APIRequestContext,
  email = currentAdminEmail(),
) {
  const response = await request.post("/api/auth/sign-in/email", {
    headers: { origin: adminOrigin },
    data: { email, password: adminPassword },
  });

  expect(response.status()).toBe(200);
}
