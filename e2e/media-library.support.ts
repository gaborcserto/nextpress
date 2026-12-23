import { expect, type Locator, type Page } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
  "base64",
);
export const web = "http://localhost:49200";
export const headers = {
  origin: "http://localhost:49201",
  "content-type": "application/json",
};

export async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await expect(async () => {
    await page
      .getByRole("button", { name: "Show password" })
      .click({ timeout: 1000 });
    await expect(
      page.getByRole("button", { name: "Show password" }),
    ).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

export async function bounds(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error("Expected a visible toolbar control");
  }

  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

export async function expectCenteredIcon(
  button: Locator,
  { square = true }: { square?: boolean } = {},
) {
  const graphic = button.locator(":scope > svg");
  await expect(graphic).toHaveCount(1);
  await expect(button).not.toHaveAttribute("aria-busy");

  const [outer, icon, layout] = await Promise.all([
    bounds(button),
    bounds(graphic),
    button.evaluate((element) => {
      const { padding, flexShrink } = getComputedStyle(element);

      return { padding, flexShrink };
    }),
  ]);

  expect(layout).toEqual({ padding: "0px", flexShrink: "0" });

  if (square) {
    expect(outer.width).toBe(outer.height);
  }

  expect(icon.x).toBeGreaterThanOrEqual(outer.x);
  expect(icon.y).toBeGreaterThanOrEqual(outer.y);
  expect(icon.right).toBeLessThanOrEqual(outer.right);
  expect(icon.bottom).toBeLessThanOrEqual(outer.bottom);
  expect(icon.x + icon.width / 2).toBeCloseTo(outer.x + outer.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(outer.y + outer.height / 2, 0);

  return outer;
}
