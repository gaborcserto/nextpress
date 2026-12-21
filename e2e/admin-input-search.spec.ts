import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

const screenshotDirectory = ".notes/admin-redesign/input-search-regression";

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  const themeTrigger = page.getByRole("button", { name: /^Theme:/ });
  await expect
    .poll(async () => {
      if ((await themeTrigger.getAttribute("aria-expanded")) === "true") {
        return true;
      }

      await themeTrigger.press("ArrowDown");

      return (await themeTrigger.getAttribute("aria-expanded")) === "true";
    })
    .toBe(true);
  await page.keyboard.press("Escape");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
}

async function screenshot(page: Page, name: string) {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDirectory, name),
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

async function expectLeadingIconClearance(input: Locator) {
  const geometry = await input.evaluate((element) => {
    const field = element.getBoundingClientRect();
    const icon = element.parentElement?.querySelector<HTMLElement>(
      ':scope > span[aria-hidden="true"]',
    );

    if (!icon) {
      throw new Error("Expected a leading decorative search icon");
    }

    const iconBounds = icon.getBoundingClientRect();

    return {
      paddingInlineStart: Number.parseFloat(
        getComputedStyle(element).paddingInlineStart,
      ),
      fieldHeight: field.height,
      fieldStart: field.x,
      fieldTop: field.y,
      iconEnd: iconBounds.right,
      iconHeight: iconBounds.height,
      iconStart: iconBounds.x,
      iconTop: iconBounds.y,
    };
  });

  expect(geometry.paddingInlineStart).toBeGreaterThanOrEqual(
    geometry.iconEnd - geometry.fieldStart + 8,
  );
  expect(geometry.iconTop + geometry.iconHeight / 2).toBeCloseTo(
    geometry.fieldTop + geometry.fieldHeight / 2,
    0,
  );
}

async function expectTrailingIconClearance(input: Locator) {
  const geometry = await input.evaluate((element) => {
    const field = element.getBoundingClientRect();
    const icon = element.parentElement?.querySelector<HTMLElement>(
      ':scope > span[aria-hidden="true"]',
    );

    if (!icon) {
      throw new Error("Expected a trailing decorative search icon");
    }

    const iconBounds = icon.getBoundingClientRect();

    return {
      paddingInlineEnd: Number.parseFloat(
        getComputedStyle(element).paddingInlineEnd,
      ),
      fieldHeight: field.height,
      fieldEnd: field.right,
      fieldTop: field.y,
      iconEnd: iconBounds.right,
      iconHeight: iconBounds.height,
      iconStart: iconBounds.left,
      iconTop: iconBounds.y,
    };
  });

  expect(geometry.paddingInlineEnd).toBeGreaterThanOrEqual(
    geometry.fieldEnd - geometry.iconStart + 8,
  );
  expect(geometry.iconTop + geometry.iconHeight / 2).toBeCloseTo(
    geometry.fieldTop + geometry.fieldHeight / 2,
    0,
  );
}

test("@cross-browser keeps shared search inputs clear of their icons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);

  await page.goto("/admin/settings/menus");
  const menuSearch = page.getByRole("searchbox", { name: "Search pages" });
  await expect(menuSearch).toBeVisible();
  await expect(menuSearch).toHaveAttribute("placeholder", "Search pages");
  await expectLeadingIconClearance(menuSearch);
  await screenshot(page, `${test.info().project.name}-menus-light-desktop.png`);

  await menuSearch.fill("Existing page");
  await expect(menuSearch).toHaveValue("Existing page");
  await expectLeadingIconClearance(menuSearch);
  await screenshot(page, `${test.info().project.name}-menus-filled-light.png`);

  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await screenshot(page, `${test.info().project.name}-menus-dark.png`);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectLeadingIconClearance(menuSearch);
  await screenshot(page, `${test.info().project.name}-menus-dark-mobile.png`);

  await page.goto("/admin/users");
  const usersSearch = page.getByRole("searchbox", { name: "Search users" });
  await expect(usersSearch).toBeVisible();
  await expectTrailingIconClearance(usersSearch);
  await usersSearch.fill("admin");
  await screenshot(
    page,
    `${test.info().project.name}-users-filled-dark-mobile.png`,
  );

  await page.goto("/admin/posts");
  const contentSearch = page.getByRole("searchbox", { name: "Search" });
  await expect(contentSearch).toBeVisible();
  await expect(contentSearch).toHaveCSS("padding-inline-end", "44px");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/media");
  const mediaSearch = page.getByRole("textbox", { name: "Search media" });
  await expect(mediaSearch).toBeVisible();
  await expect(mediaSearch).toHaveCSS("padding-inline-end", "44px");
  await screenshot(page, `${test.info().project.name}-media-search-dark.png`);

  await page.goto("/admin/posts/new");
  await page.getByRole("textbox", { name: "Title" }).fill("Search alignment");
  await expect(
    page.getByRole("status").filter({ hasText: "Unsaved changes" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Choose from library" }).click();
  const pickerSearch = page.getByRole("textbox", { name: "Search media" });
  await expect(pickerSearch).toBeVisible();
  await expect(pickerSearch).toHaveCSS("padding-inline-end", "44px");
  await screenshot(
    page,
    `${test.info().project.name}-media-picker-search-dark.png`,
  );
});
