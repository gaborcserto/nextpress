import { expect, test, type TestInfo } from "@playwright/test";

import {
  adminDesignMedia,
  expectCollapsedSidebarCentered,
  expectNoPageOverflow,
  inspectHeaderUtilities,
  inspectSidebarDividers,
  screenshot,
  selectTheme,
  signIn,
  systemSurface,
} from "./admin-design-support";

test("@cross-browser sign-in keeps credentials out of navigation URLs", async ({
  page,
}, testInfo: TestInfo) => {
  const diagnostics: Array<Record<string, string | string[]>> = [];

  page.on("framenavigated", (frame) => {
    const url = new URL(frame.url());

    diagnostics.push({
      event: "navigation",
      pathname: url.pathname,
      queryKeys: [...url.searchParams.keys()],
    });
  });
  page.on("pageerror", (error) => {
    diagnostics.push({ event: "pageerror", message: error.message });
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      diagnostics.push({ event: "console-error", message: message.text() });
    }
  });
  page.on("requestfailed", (request) => {
    diagnostics.push({
      event: "request-failed",
      pathname: new URL(request.url()).pathname,
      failure: request.failure()?.errorText ?? "unknown",
    });
  });

  await page.goto("/auth/sign-in");
  await signIn(page);
  await expect(page).toHaveURL(/\/admin$/);
  console.log(
    "Cross-browser sign-in diagnostics",
    JSON.stringify({ navigation: diagnostics }),
  );
  await testInfo.attach("cross-browser-sign-in-diagnostics", {
    body: JSON.stringify({ navigation: diagnostics }, null, 2),
    contentType: "application/json",
  });
  expect(
    diagnostics
      .filter((event) => event.event === "navigation")
      .every((event) => event.queryKeys?.length === 0),
  ).toBe(true);
});

test("sign-in theme follows the operating dark scheme and persists after reload", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/auth/sign-in");
  const theme = page.getByRole("button", { name: /^Theme:/ });
  await expect(theme).toHaveAccessibleName("Theme: System");
  const root = page.locator("html");
  await expect.poll(() => systemSurface(root)).toBe("rgb(37, 42, 51)");
  await expectNoPageOverflow(page);
  await screenshot(page, "sign-in-dark-320");
  await selectTheme(page, "Light");
  await page.reload();
  await expect(theme).toHaveAccessibleName("Theme: Light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.setViewportSize({ width: 1440, height: 900 });
  await screenshot(page, "sign-in-light-1440");
});

test("admin header controls share one metric in light and dark themes", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  const theme = page.getByRole("button", { name: /^Theme:/ });
  await selectTheme(page, "Light");
  await expect(theme).toHaveAccessibleName("Theme: Light");
  await inspectHeaderUtilities(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await selectTheme(page, "Dark");
  await inspectHeaderUtilities(page);
});

test("admin sidebar collapses to centered icons and expands from the keyboard", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  await selectTheme(page, "Light");
  await inspectSidebarDividers(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await selectTheme(page, "Dark");
  await page.getByRole("button", { name: "Collapse" }).click();
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeVisible();
  await inspectSidebarDividers(page);
  await expectCollapsedSidebarCentered(page);
  await expectNoPageOverflow(page);
  await screenshot(page, "sidebar-collapsed-dark-1440");
  const expandSidebar = page.getByRole("button", { name: "Expand sidebar" });
  await expandSidebar.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Collapse" })).toBeVisible();
});

test("system theme follows the operating color scheme after restoration", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  const theme = page.getByRole("button", { name: /^Theme:/ });
  const root = page.locator("html");
  await selectTheme(page, "System");
  await page.reload();
  await expect(theme).toHaveAccessibleName("Theme: System");
  await expect.poll(() => systemSurface(root)).toBe("rgb(37, 42, 51)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => systemSurface(root)).toBe("rgb(250, 251, 252)");
});

test("protects menu edits when a keyboard user changes tabs", async ({
  page,
}) => {
  await page.goto("/auth/sign-in");
  await signIn(page);
  await page.goto("/admin/settings/menus");
  const locations = page.getByRole("tablist", { name: "Menu locations" });
  const header = locations.getByRole("tab", { name: "Header" });
  const footer = locations.getByRole("tab", { name: "Footer" });
  await page.getByRole("button", { name: "Custom link", exact: true }).click();

  await header.press("ArrowRight");
  await expect(footer).toBeFocused();
  await expect(header).toHaveAttribute("aria-selected", "true");
  await footer.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: "Discard unsaved menu changes?",
  });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(footer).toBeFocused();
  await expect(header).toHaveAttribute("aria-selected", "true");

  await footer.press("Enter");
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(footer).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Footer" })).toBeVisible();
});
