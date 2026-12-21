import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

const screenshotDirectory = ".notes/admin-redesign/select-visual-regression";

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
  await expect(
    page.getByRole("heading", { level: 1, name: /^(Good|Welcome)/ }),
  ).toBeVisible();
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

/** The shared control radius; the URL field is grouped with a prefix, so it is not a fair reference. */
async function controlRadius(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.borderRadius = "var(--radius-control)";
    document.body.append(probe);
    const radius = getComputedStyle(probe).borderRadius;
    probe.remove();

    return radius;
  });
}

async function selectAndInputStyles(status: Locator, title: Locator) {
  const read = async (control: Locator) =>
    control.evaluate((element) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();

      return {
        alignItems: style.alignItems,
        backgroundColor: style.backgroundColor,
        blockSize: bounds.height,
        borderColor: style.borderColor,
        borderRadius: style.borderRadius,
        borderWidth: style.borderWidth,
        boxSizing: style.boxSizing,
        color: style.color,
        display: style.display,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        letterSpacing: style.letterSpacing,
        lineHeight: style.lineHeight,
        outlineColor: style.outlineColor,
        outlineOffset: style.outlineOffset,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        paddingBlockEnd: style.paddingBlockEnd,
        paddingBlockStart: style.paddingBlockStart,
        paddingInlineEnd: style.paddingInlineEnd,
        paddingInlineStart: style.paddingInlineStart,
        textAlign: style.textAlign,
      };
    });
  const picker = await status.evaluate((element: HTMLSelectElement) => {
    if (!CSS.supports("appearance", "base-select")) {
      return null;
    }

    const option = element.options.item(0);

    if (!option) {
      throw new Error("The publishing select must have options");
    }

    const pickerStyle = getComputedStyle(element, "::picker(select)");
    const optionStyle = getComputedStyle(option);

    return {
      background: pickerStyle.backgroundColor,
      borderRadius: pickerStyle.borderRadius,
      insetBlockEnd: pickerStyle.insetBlockEnd,
      insetBlockStart: pickerStyle.insetBlockStart,
      option: {
        minBlockSize: optionStyle.minBlockSize,
        paddingBlockStart: optionStyle.paddingBlockStart,
        paddingInlineStart: optionStyle.paddingInlineStart,
      },
      position: pickerStyle.position,
      positionArea: pickerStyle.getPropertyValue("position-area"),
      top: pickerStyle.top,
      transitionDuration: pickerStyle.transitionDuration,
      translate: pickerStyle.translate,
    };
  });

  return {
    supportsBaseSelect: await status.evaluate(() =>
      CSS.supports("appearance", "base-select"),
    ),
    supportsOpenPseudo: await status.evaluate(() =>
      CSS.supports("selector(select:open)"),
    ),
    select: await read(status),
    input: await read(title),
    picker,
  };
}

test("@cross-browser keeps the native Admin Select aligned and usable", async ({
  page,
}, testInfo) => {
  await signIn(page);
  await page.goto("/admin/posts/new");

  const status = page.getByRole("combobox", { name: "Status" });
  const title = page.getByRole("textbox", { name: "Title" });
  // The editorial title is intentionally taller; compare with a standard text field.
  const standardInput = page.getByRole("textbox", { name: "URL", exact: true });
  await expect(status).toBeVisible();
  await expect(title).toBeVisible();
  await title.fill("Select alignment");

  const lightStyles = await selectAndInputStyles(status, standardInput);
  expect(lightStyles.select.blockSize).toBe(lightStyles.input.blockSize);
  expect(lightStyles.select.fontFamily).toBe(lightStyles.input.fontFamily);
  expect(lightStyles.select.fontSize).toBe(lightStyles.input.fontSize);
  expect(lightStyles.select.lineHeight).toBe(lightStyles.input.lineHeight);
  expect(lightStyles.select.borderRadius).toBe(await controlRadius(page));
  expect(lightStyles.select.paddingInlineStart).toBe(
    lightStyles.input.paddingInlineStart,
  );

  if (lightStyles.supportsBaseSelect && lightStyles.supportsOpenPseudo) {
    expect(lightStyles.select.display).toBe("flex");
    expect(lightStyles.select.alignItems).toBe("center");
    expect(lightStyles.picker?.option.minBlockSize).toBe("36px");
  }

  console.log(
    `Admin Select light computed styles (${testInfo.project.name})`,
    JSON.stringify(lightStyles),
  );
  await testInfo.attach(`select-light-${testInfo.project.name}`, {
    body: JSON.stringify(lightStyles, null, 2),
    contentType: "application/json",
  });
  await capture(page, testInfo, "closed-light");

  await status.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(status).toBeFocused();
  const focusStyles = await status.evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      boxShadow: style.boxShadow,
      focusVisible: element.matches(":focus-visible"),
      outlineStyle: style.outlineStyle,
    };
  });
  expect(focusStyles.focusVisible).toBe(true);
  expect(focusStyles.boxShadow).not.toBe("none");
  expect(focusStyles.outlineStyle).toBe("none");
  await capture(page, testInfo, "focused-light");
  await page.emulateMedia({ forcedColors: "active" });
  const forcedColorsFocus = await status.evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });
  expect(forcedColorsFocus.outlineColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(forcedColorsFocus.outlineStyle).toBe("solid");
  expect(forcedColorsFocus.outlineWidth).toBe("2px");
  await page.emulateMedia({ forcedColors: "none" });

  if (lightStyles.supportsBaseSelect && lightStyles.supportsOpenPseudo) {
    await status.click();
    await expect
      .poll(() => status.evaluate((element) => element.matches(":open")))
      .toBe(true);
    const publishedOption = status.getByRole("option", { name: "Published" });
    await publishedOption.hover();
    const hoveredOption = await publishedOption.evaluate((element) => {
      const style = getComputedStyle(element);

      return {
        backgroundColor: style.backgroundColor,
        outlineStyle: style.outlineStyle,
      };
    });
    expect(hoveredOption.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(hoveredOption.outlineStyle).toBe("solid");
    await page.waitForTimeout(200);
    const openPicker = await status.evaluate((element) => {
      const style = getComputedStyle(element, "::picker(select)");

      return {
        opacity: style.opacity,
        positionArea: style.getPropertyValue("position-area"),
        top: style.top,
        translate: style.translate,
      };
    });
    console.log(
      `Admin Select open picker (${testInfo.project.name})`,
      JSON.stringify(openPicker),
    );
    await capture(page, testInfo, "open-light");
    await status.press("Escape");
    await expect
      .poll(() => status.evaluate((element) => element.matches(":open")))
      .toBe(false);
  }

  await status.focus();

  if (!lightStyles.supportsBaseSelect || !lightStyles.supportsOpenPseudo) {
    await status.press("Alt+ArrowDown");
    await status.press("Escape");
    await expect(status).toBeFocused();
  }

  await status.press("p");
  await expect(status).toHaveValue("PUBLISHED");
  await page.waitForTimeout(1_100);
  await status.press("d");
  await expect(status).toHaveValue("DRAFT");
  await page.waitForTimeout(1_100);
  await status.press("p");
  await expect(status).toHaveValue("PUBLISHED");

  if (lightStyles.supportsBaseSelect && lightStyles.supportsOpenPseudo) {
    await status.click();
    await status.getByRole("option", { name: "Draft" }).click();
    await expect(status).toHaveValue("DRAFT");
    await status.focus();
    await page.waitForTimeout(1_100);
    await status.press("p");
    await expect(status).toHaveValue("PUBLISHED");
  }

  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await capture(page, testInfo, "closed-dark");
  await status.focus();

  if (lightStyles.supportsBaseSelect && lightStyles.supportsOpenPseudo) {
    await status.click();
    await expect
      .poll(() => status.evaluate((element) => element.matches(":open")))
      .toBe(true);
    await page.waitForTimeout(200);
    await capture(page, testInfo, "open-dark");
    await status.press("Escape");
    await expect(status).toBeFocused();
    await expect(status).toHaveValue("PUBLISHED");
  }

  if (lightStyles.supportsBaseSelect && lightStyles.supportsOpenPseudo) {
    const darkStyles = await selectAndInputStyles(status, standardInput);
    expect(darkStyles.picker?.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(darkStyles.picker?.option.minBlockSize).not.toBe("auto");
    expect(darkStyles.select.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  }
});
