import { expect, test, type Page } from "@playwright/test";

const viewports = [375, 390, 768, 1024, 1280, 1440, 1920];

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectNoOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
}

test("Settings is one page with independent columns and a collapsed OAuth accordion", async ({
  page,
}) => {
  test.setTimeout(120_000);

  await signIn(page);
  await page.goto("/admin/settings");

  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Publishing", exact: true }),
  ).toBeVisible({ timeout: 25_000 });

  for (const width of viewports) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoOverflow(page);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  const columns = page.locator(".admin-settings-column");
  await expect(columns).toHaveCount(2);
  const left = await columns.nth(0).boundingBox();
  const right = await columns.nth(1).boundingBox();
  expect(left?.x ?? 0).toBeLessThan(right?.x ?? 0);

  const oauth = page.locator('[data-slot="oauth"] details').first();
  await expect(oauth).not.toHaveAttribute("open");
  await page.locator('[data-slot="oauth"] summary').first().click();
  await expect(oauth).toHaveAttribute("open");

  const github = page
    .locator('[data-slot="oauth"] summary')
    .filter({ hasText: /github/i });
  await github.click();
  await expect(
    page.getByRole("textbox", { name: "github client ID" }),
  ).toBeVisible();
});

test("Settings saves the announcement with the page action", async ({
  page,
}) => {
  test.setTimeout(120_000);

  await signIn(page);
  await page.goto("/admin/settings");
  const toggle = page.getByRole("checkbox", { name: "Show announcement" });
  await expect(toggle).toBeVisible({ timeout: 25_000 });
  await expect(
    page.getByRole("button", { name: "Cancel", exact: true }),
  ).toHaveCount(0);

  if (!(await toggle.isChecked())) {
    await toggle.check();
  }

  const text = page.getByLabel("Announcement text");
  await text.fill(`Settings check ${Date.now()}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Unsaved changes")).toHaveCount(0, {
    timeout: 25_000,
  });
  await page.reload();
  await expect(page.getByLabel("Announcement text")).not.toHaveValue("");
});
