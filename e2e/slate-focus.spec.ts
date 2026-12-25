import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

const adminOrigin = "http://localhost:49201";

type FocusRing = {
  outlineStyle: string;
  outlineWidth: string;
  outlineOffset: string;
  outlineColor: string;
  boxShadow: string;
  borderRadius: string;
};

async function signIn(page: Page) {
  await page.goto(`${adminOrigin}/auth/sign-in`);
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

/** The shared editor control: the wrapper that holds the toolbar and the editable area. */
function controlOf(editable: Locator): Locator {
  return editable.locator("xpath=../..");
}

/** Computed focus indication of an element's overlay (`::after`) or of the element itself. */
function ringOf(locator: Locator, pseudo: "::after" | "" = "") {
  return locator.evaluate((element, target): FocusRing => {
    const style = getComputedStyle(element, target || null);

    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineOffset: style.outlineOffset,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
      borderRadius: style.borderRadius,
    };
  }, pseudo);
}

async function geometry(locator: Locator) {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();

    // Document coordinates: focusing a field may scroll the page, which is not a layout shift.
    return {
      x: box.x,
      y: box.y + window.scrollY,
      width: box.width,
      height: box.height,
    };
  });
}

/**
 * Editor pages keep settling after the control is visible (the action bar wraps once its
 * controls hydrate), so the baseline is taken only after two consecutive samples agree.
 */
async function waitForLayoutToSettle(page: Page, control: Locator) {
  let previous = "";

  await expect
    .poll(async () => {
      const sample = JSON.stringify([
        await geometry(control),
        await page.evaluate(() => document.documentElement.scrollHeight),
      ]);
      const settled = sample === previous;

      previous = sample;

      return settled;
    })
    .toBe(true);
}

/** Representative captures of the focused control, kept in the ignored checkpoint folder. */
function screenshotPath(name: string) {
  const directory = path.resolve(".notes", "embed-completion", "screenshots");
  mkdirSync(directory, { recursive: true });

  return path.join(directory, name);
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("the shared editor control shows one focus ring that matches Admin fields", async ({
  page,
}) => {
  test.setTimeout(180_000);

  for (const [kind, width] of [
    ["posts", 320],
    ["posts", 768],
    ["posts", 1280],
    ["pages", 320],
    ["pages", 768],
    ["pages", 1280],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${adminOrigin}/admin/${kind}/new`);
    const title = page.getByRole("textbox", { name: /^Title/ });
    const body = page.getByRole("textbox", { name: "Content", exact: true });
    const control = controlOf(body);
    await expect(body).toBeVisible();

    // Before focus: no indication on the control, the editable area or the heading-free card.
    expect(
      (await ringOf(control, "::after")).outlineStyle,
      `${width}px idle`,
    ).toBe("none");

    await waitForLayoutToSettle(page, control);
    const before = await geometry(control);
    await body.click();

    // The overlay is the single focus indication for toolbar and content together.
    const ring = await ringOf(control, "::after");
    expect(ring.outlineStyle, `${width}px focused`).toBe("solid");
    expect(ring.outlineWidth).toBe("1px");
    expect(ring.outlineOffset).toBe("-1px");

    // The editable area itself draws no outline of its own.
    expect((await ringOf(body)).outlineStyle, `${width}px editable`).toBe(
      "none",
    );

    // Same halo as a focused Admin field. The field's focus halo is on the input element itself.
    await title.focus();
    const field = await ringOf(title);
    await body.click();
    const editorRing = await ringOf(control, "::after");
    expect(editorRing.boxShadow, `${width}px halo matches Input`).toBe(
      field.boxShadow,
    );

    // Focus changes must not move or resize the control.
    const after = await geometry(control);
    expect(after).toEqual(before);

    // Keyboard focus moves from the body back into the toolbar: the control keeps its ring and the button keeps its own.
    await body.focus();
    await page.keyboard.press("Shift+Tab");
    const toolbarButton = control.getByRole("button").last();
    expect(
      (await ringOf(control, "::after")).outlineStyle,
      `${width}px toolbar focus`,
    ).toBe("solid");
    expect(
      await toolbarButton.evaluate(
        (element) => element === document.activeElement,
      ),
      `${width}px toolbar focused`,
    ).toBe(true);

    await control.screenshot({
      path: screenshotPath(`${kind}-${width}px-focused-control.png`),
    });

    // The Content heading stays outside the focus boundary.
    expect(
      await control.getByRole("heading", { name: "Content" }).count(),
    ).toBe(0);
  }
});

test("each toolbar control keeps its own keyboard indicator", async ({
  page,
}) => {
  await page.goto(`${adminOrigin}/admin/posts/new`);
  const body = page.getByRole("textbox", { name: "Content", exact: true });
  await body.click();
  const bold = page
    .getByRole("region", { name: "Content" })
    .getByRole("button", { name: "Bold", exact: true });
  await bold.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");

  const boldRing = await ringOf(bold);
  expect(boldRing.outlineStyle).toBe("solid");
  expect(boldRing.outlineWidth).not.toBe("0px");
});

test("opening a toolbar dialog hides the control ring and returning restores focus", async ({
  page,
}) => {
  await page.goto(`${adminOrigin}/admin/posts/new`);
  const body = page.getByRole("textbox", { name: "Content", exact: true });
  await body.click();
  const control = controlOf(body);
  const embed = page.getByRole("button", { name: "Embed", exact: true });
  await embed.click();

  const dialog = page.getByRole("dialog", { name: "Insert embed" });
  await expect(dialog).toBeVisible();
  expect((await ringOf(control, "::after")).outlineStyle, "dialog open").toBe(
    "none",
  );

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // Focus returns into the editor it came from, so the control shows its ring again.
  expect(
    await control.evaluate((element) =>
      element.contains(document.activeElement),
    ),
    "focus returned to the control",
  ).toBe(true);
  expect((await ringOf(control, "::after")).outlineStyle, "dialog closed").toBe(
    "solid",
  );
});

test("the control follows the theme and forced-colors mode", async ({
  page,
}) => {
  await page.goto(`${adminOrigin}/admin/posts/new`);
  const body = page.getByRole("textbox", { name: "Content", exact: true });
  const control = controlOf(body);
  await body.click();

  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await body.click();
  expect((await ringOf(control, "::after")).outlineStyle, "dark theme").toBe(
    "solid",
  );

  await page.emulateMedia({ forcedColors: "active" });
  const forced = await ringOf(control, "::after");
  expect(forced.outlineStyle, "forced colors").toBe("solid");
  expect(forced.outlineWidth).toBe("2px");
});

test("the summary editor and the body editor share the same focus treatment", async ({
  page,
}) => {
  await page.goto(`${adminOrigin}/admin/posts/new`);
  const summary = page
    .getByRole("region", { name: "Summary" })
    .getByRole("textbox");
  await summary.click();
  const summaryControl = controlOf(summary);
  await expect(summaryControl).toBeVisible();
  const ring = await ringOf(summaryControl, "::after");
  expect(ring.outlineStyle).toBe("solid");
  expect(ring.borderRadius).not.toBe("0px");
});
