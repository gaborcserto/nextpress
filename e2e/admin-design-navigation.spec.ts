import { expect, test } from "@playwright/test";

import {
  adminDesignMedia,
  expectNoPageOverflow,
  screenshot,
  selectTheme,
  signIn,
} from "./admin-design-support";

test("mobile navigation overlay keeps full labels and restores focus", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.emulateMedia(adminDesignMedia);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/auth/sign-in");
  await signIn(page);
  const navigationTrigger = page.getByRole("button", {
    name: "Open navigation",
  });
  await navigationTrigger.press("Enter");
  const navigation = page.getByRole("dialog", { name: "Admin navigation" });
  await expect(
    navigation.getByRole("button", { name: "Close navigation" }),
  ).toBeFocused();
  await expect(navigation).toHaveCSS("width", "390px");
  await expect(navigation).toHaveCSS("height", "760px");
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  await page
    .getByRole("button", { name: "Open user menu", includeHidden: true })
    .focus();
  await expect(
    navigation.getByRole("button", { name: "Close navigation" }),
  ).toBeFocused();
  const expandedLabel = "Szerepkörök és hozzáférési beállítások";
  await navigation
    .getByRole("link", { name: "Settings" })
    .locator("span")
    .evaluate((label, text) => {
      label.textContent = text;
    }, expandedLabel);
  await expect(
    navigation.getByRole("link", { name: expandedLabel }),
  ).toBeVisible();
  const horizontalOverflow = await navigation.evaluate(
    (dialog) => dialog.scrollWidth - dialog.clientWidth,
  );
  expect(horizontalOverflow).toBeLessThanOrEqual(1);

  await screenshot(page, "navigation-mobile-390");
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(navigationTrigger).toBeFocused();
});

test("dark short navigation overlay keeps the Menus link in view at 200% text", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/auth/sign-in");
  await signIn(page);
  const navigationTrigger = page.getByRole("button", {
    name: "Open navigation",
  });
  const navigation = page.getByRole("dialog", { name: "Admin navigation" });
  await selectTheme(page, "Dark");
  await page.setViewportSize({ width: 320, height: 300 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  // A text-scale change is applied on the next frames. Two frames let the browser lay out the
  // rem-based overlay before it opens; opening in the same frame measured provisional metrics,
  // and the focus scroll then landed on a link that the settled layout moved out of view.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  await navigationTrigger.press("Enter");
  const menus = navigation.getByRole("link", { name: "Menus", exact: true });
  await menus.focus();
  await expect(menus).toBeInViewport();
  await expect(menus).toHaveCSS("outline-style", "solid");
  await expect(
    navigation.getByRole("button", { name: "Close navigation" }),
  ).toBeInViewport();
  await expectNoPageOverflow(page);
  await screenshot(page, "navigation-dark-short-320-text-200");
  await page.keyboard.press("Escape");
  await expect(navigationTrigger).toBeFocused();
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("font-size"),
  );
});

test("account menu keeps keyboard order, fits the topbar and restores focus", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 760 });

  const account = page.getByRole("button", { name: "Open user menu" });
  await account.focus();
  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu", { name: "User menu" });
  await expect(menu.getByRole("menuitem", { name: "Profile" })).toBeFocused();
  const topbar = await page.locator(".admin-topbar").evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);

    return {
      left:
        bounds.left +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.paddingLeft),
      right:
        bounds.right -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingRight),
    };
  });

  const menuBounds = await menu.boundingBox();

  if (!menuBounds) {
    throw new Error("User menu is not visible");
  }

  expect(menuBounds.x).toBeGreaterThanOrEqual(topbar.left - 1);
  expect(menuBounds.x + menuBounds.width).toBeLessThanOrEqual(topbar.right + 1);
  expect(menuBounds.width).toBeCloseTo(topbar.right - topbar.left, 0);
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeFocused();
  await screenshot(page, "account-mobile-390");
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.click();
  await page.locator("main").click({ position: { x: 4, y: 4 } });
  await expect(menu).toBeHidden();
  await account.press("Enter");
  await expect(menu.getByRole("menuitem", { name: "Profile" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toBeHidden();
});

test("theme menu moves focus with arrow and End keys and returns focus to its trigger", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/auth/sign-in");
  await signIn(page);
  const theme = page.getByRole("button", { name: /^Theme:/ });
  await expect(theme).toBeEnabled();
  await theme.press("ArrowDown");
  const themeMenu = page.getByRole("menu", { name: "Theme" });
  await expect(theme).toHaveAttribute("aria-expanded", "true");
  await expect(
    themeMenu.getByRole("menuitemradio", { name: "Light" }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    themeMenu.getByRole("menuitemradio", { name: "System" }),
  ).toBeFocused();
  await expect(
    themeMenu.getByRole("menuitemradio", { name: "System" }),
  ).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Escape");
  await expect(themeMenu).toBeHidden();
  await expect(theme).toHaveAttribute("aria-expanded", "false");
  await expect(theme).toBeFocused();
});
