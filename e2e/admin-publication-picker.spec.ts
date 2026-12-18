import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const screenshotDirectory = ".notes/admin-redesign/final/picker";

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function setTheme(page: Page, option: "Light" | "Dark") {
  const trigger = page.getByRole("button", { name: /^Theme:/ });
  const choice = page.getByRole("menuitemradio", { name: option, exact: true });
  await trigger.click();

  if (!(await choice.isVisible())) {
    await trigger.click();
  }

  await choice.click();
}

async function background(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      backgroundColor: style.backgroundColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });
}

test("publish date picker keeps default, hover and focus states inside the viewport in both themes", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);

  for (const theme of ["Light", "Dark"] as const) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/admin/posts/new");
      await setTheme(page, theme);

      const trigger = page.getByRole("button", {
        name: "Open calendar",
        exact: true,
      });
      await trigger.click();
      const picker = page.getByRole("dialog", { name: "Choose publish date" });
      await expect(picker).toBeVisible();

      const box = await picker.boundingBox();
      expect(box, "picker is measurable").not.toBeNull();
      const viewport = page.viewportSize();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        (viewport?.width ?? 0) + 1,
      );
      await page.screenshot({
        path: `${screenshotDirectory}/picker-${width}-${theme.toLowerCase()}-default.png`,
      });

      const today = picker.getByRole("button", { name: "Today", exact: true });
      const base = await background(page, "Today");
      await today.hover();
      await page.waitForTimeout(150);
      const hover = await background(page, "Today");
      expect(hover.backgroundColor).not.toBe(base.backgroundColor);
      await page.screenshot({
        path: `${screenshotDirectory}/picker-${width}-${theme.toLowerCase()}-hover.png`,
      });

      await page.mouse.move(4, 4);
      await picker.getByRole("button", { name: /^Next month$/ }).focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const focused = picker.getByRole("button", { name: /^Next month$/ });
      await expect(focused).toBeFocused();
      const focus = await background(page, "Next month");
      expect(focus.outlineStyle).toBe("solid");
      expect(focus.outlineWidth).toBe("2px");
      await page.screenshot({
        path: `${screenshotDirectory}/picker-${width}-${theme.toLowerCase()}-focus.png`,
      });

      await page.keyboard.press("Escape");
      await expect(picker).toBeHidden();
      await expect(trigger).toBeFocused();
    }
  }
});
