import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const screenshotDirectory = ".notes/admin-redesign/action-button-regression";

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
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({
    path: path.join(
      screenshotDirectory,
      `${testInfo.project.name}-${name}.png`,
    ),
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

async function background(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    const icon = element.querySelector<SVGElement>("svg");

    return {
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
      color: style.color,
      display: style.display,
      gap: style.gap,
      inlinePadding: style.paddingInline,
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      iconCentered: icon
        ? (() => {
            const iconBounds = icon.getBoundingClientRect();

            return (
              Math.abs(
                iconBounds.top +
                  iconBounds.height / 2 -
                  (bounds.top + bounds.height / 2),
              ) < 1
            );
          })()
        : null,
    };
  });
}

test("@cross-browser keeps row action menu hover and focus states distinct", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto("/admin/posts");

  const trigger = page.getByRole("button", { name: /^Actions for / }).first();
  await expect(trigger).toBeVisible();

  const baseTrigger = await background(trigger);
  await trigger.hover();
  await page.waitForTimeout(200);
  const hoverTrigger = await background(trigger);
  expect(hoverTrigger.backgroundColor).not.toBe(baseTrigger.backgroundColor);
  expect(hoverTrigger.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  await capture(page, testInfo, "row-action-hover-light");
  await page.mouse.down();
  const activeTrigger = await background(trigger);
  await page.mouse.move(8, 8);
  await page.mouse.up();
  expect(activeTrigger.backgroundColor).not.toBe(hoverTrigger.backgroundColor);
  await capture(page, testInfo, "row-action-active-light");

  let focusTrigger: Awaited<ReturnType<typeof background>> | null = null;

  if (testInfo.project.name !== "webkit") {
    await page.mouse.move(8, 8);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(trigger).toBeFocused();
    focusTrigger = await background(trigger);
    expect(focusTrigger.outlineStyle).toBe("solid");
    expect(focusTrigger.outlineWidth).toBe("2px");
    await capture(page, testInfo, "row-action-focus-light");

    await page.emulateMedia({ forcedColors: "active" });
    const forcedColorsFocus = await background(trigger);
    expect(forcedColorsFocus.outlineStyle).toBe("solid");
    expect(forcedColorsFocus.outlineWidth).toBe("2px");
    await page.emulateMedia({ forcedColors: "none" });
  }

  await trigger.click();
  const menu = page.getByRole("menu", { name: /^Actions for / }).first();
  const edit = menu.getByRole("menuitem", { name: "Edit" });
  const remove = menu.getByRole("menuitem", { name: "Delete" });
  await edit.hover();
  await page.waitForTimeout(200);
  const hoverEdit = await background(edit);
  await remove.hover();
  await page.waitForTimeout(200);
  const hoverDelete = await background(remove);
  expect(hoverDelete.backgroundColor).toBe(hoverEdit.backgroundColor);
  expect(hoverDelete.color).not.toBe(hoverEdit.color);
  await capture(page, testInfo, "row-action-delete-hover-light");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");

  await trigger.hover();
  await page.waitForTimeout(200);
  const darkHoverTrigger = await background(trigger);
  expect(darkHoverTrigger.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  await capture(page, testInfo, "row-action-hover-dark");

  const states = {
    baseTrigger,
    hoverTrigger,
    activeTrigger,
    focusTrigger,
    hoverEdit,
    hoverDelete,
    darkHoverTrigger,
  };
  await testInfo.attach("action-button-computed-states", {
    body: JSON.stringify(states, null, 2),
    contentType: "application/json",
  });
  console.log("Action button computed states", JSON.stringify(states));
});
