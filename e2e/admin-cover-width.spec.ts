import { expect, test, type Page } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

test("post cover uploader stays inside its publishing section", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/posts/new");

  const coverSection = page
    .locator("section.admin-surface")
    .filter({ has: page.getByRole("heading", { name: "Cover image" }) });
  const dropzone = coverSection.locator("section.border-dashed");
  await expect(coverSection).toBeVisible();
  await expect(dropzone).toBeVisible();

  const [sectionBox, dropzoneBox] = await Promise.all([
    coverSection.boundingBox(),
    dropzone.boundingBox(),
  ]);

  if (!sectionBox || !dropzoneBox) {
    throw new Error("Cover section or dropzone is not measurable");
  }

  expect(dropzoneBox.x).toBeGreaterThanOrEqual(sectionBox.x);
  expect(dropzoneBox.x + dropzoneBox.width).toBeLessThanOrEqual(
    sectionBox.x + sectionBox.width + 1,
  );
});
