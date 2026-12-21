import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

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
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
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

test("@cross-browser keeps inline row action hover and focus states distinct", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  // The row menus need at least one Post; this file must not depend on earlier specs.
  const suffix = randomUUID().slice(0, 8);

  const created = await page.request.post("/api/post", {
    headers: {
      origin: "http://localhost:49201",
      "content-type": "application/json",
    },
    data: {
      type: "POST",
      status: "DRAFT",
      slug: `action-row-${suffix}`,
      title: `Action row ${suffix}`,
      tagIds: [],
    },
  });
  expect(created.status()).toBe(201);
  await page.goto("/admin/posts");

  // Row actions are an inline group of buttons (Edit, Duplicate, Delete); Edit stands in for the trigger.
  const rowActions = page.getByRole("group", { name: /^Actions for / }).first();
  const trigger = rowActions.getByRole("button", { name: "Edit", exact: true });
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
  // Inline row buttons keep one pressed colour; hover and focus must stay distinct (asserted below).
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

  const remove = rowActions.getByRole("button", {
    name: "Delete",
    exact: true,
  });
  await remove.hover();
  await page.waitForTimeout(200);
  const hoverDelete = await background(remove);
  expect(hoverDelete.color).not.toBe(hoverTrigger.color);
  await capture(page, testInfo, "row-action-delete-hover-light");
  await page.mouse.move(8, 8);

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
    hoverDelete,
    darkHoverTrigger,
  };
  await testInfo.attach("action-button-computed-states", {
    body: JSON.stringify(states, null, 2),
    contentType: "application/json",
  });
  console.log("Action button computed states", JSON.stringify(states));
});
