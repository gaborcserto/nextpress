import { expect, test, type Page } from "@playwright/test";

import { signInAsAdmin } from "./admin-session";

const widths = [390, 768, 1440];
const screenshotDirectory = ".notes/admin-redesign/screenshots-admin0342";

type Bounds = { left: number; right: number; width: number };
type Screen = { path: string; name: string; heading: string };

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(
    overflow,
    `Unexpected overflow at ${page.url()} and ${page.viewportSize()?.width}px`,
  ).toBeLessThanOrEqual(1);
}

async function getBounds(page: Page, selector: string): Promise<Bounds> {
  return await page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();

    return { left: rect.left, right: rect.right, width: rect.width };
  });
}

/** Lists share the page gutters with their toolbar and table. */
async function expectListAligned(
  page: Page,
  screen: Screen,
  workspace: Bounds,
) {
  const records = page.getByRole("table", { name: screen.heading });
  await expect(records).toBeVisible();

  const toolbar = await getBounds(
    page,
    ".admin-adaptive-list .admin-list-toolbar",
  );

  const table = await getBounds(page, ".admin-adaptive-list");
  expect(Math.abs(toolbar.left - workspace.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(toolbar.right - workspace.right)).toBeLessThanOrEqual(1);
  expect(table.left).toBeCloseTo(workspace.left, 0);
  expect(table.right).toBeCloseTo(workspace.right, 0);
}

/** Editor columns stack below the content at narrow widths and sit side by side at 1440px. */
async function expectEditorColumns(page: Page, width: number) {
  const layout = page.locator(".admin-writing-layout");
  await expect(layout).toBeVisible();

  const primary = page.locator(
    ".admin-writing-layout > .admin-writing-primary",
  );
  const aside = page.locator(".admin-writing-layout > .admin-editor-aside");

  const layoutBounds = await layout.boundingBox();
  const primaryBounds = await primary.boundingBox();
  const asideBounds = await aside.boundingBox();

  if (!layoutBounds || !primaryBounds || !asideBounds) {
    throw new Error("Editor columns should have measurable bounds");
  }

  expect(primaryBounds.x).toBeCloseTo(layoutBounds.x, 0);
  expect(primaryBounds.width).toBeGreaterThan(0);

  if (width >= 1440) {
    expect(asideBounds.x).toBeGreaterThan(primaryBounds.x);
  } else {
    expect(asideBounds.y).toBeGreaterThanOrEqual(
      primaryBounds.y + primaryBounds.height,
    );
  }
}

async function expectResponsiveScreen(
  page: Page,
  screen: Screen,
  width: number,
): Promise<Bounds> {
  await page.goto(screen.path);
  await expect(
    page.getByRole("heading", {
      name: screen.heading,
      level: 1,
      exact: true,
    }),
  ).toBeVisible();
  await expectNoOverflow(page);

  const workspace = await getBounds(page, ".admin-page");
  const header = await getBounds(page, ".admin-page-header");
  expect(header.left).toBeCloseTo(workspace.left, 0);
  expect(header.right).toBeCloseTo(workspace.right, 0);

  if (screen.name.endsWith("-list")) {
    await expectListAligned(page, screen, workspace);
  } else {
    await expectEditorColumns(page, width);
  }

  return workspace;
}

/** The mobile navigation dialog opens only once its trigger is enabled after hydration. */
async function openMobileMenusLink(page: Page) {
  const openNavigation = page.getByRole("button", { name: "Open navigation" });
  await expect(openNavigation).toBeEnabled();
  await openNavigation.press("Enter");
  const menuSettings = page.getByRole("dialog").getByRole("link", {
    name: "Menus",
    exact: true,
  });
  await expect(menuSettings).toBeVisible();

  return menuSettings;
}

/** The date picker must fit a 320px viewport without clipping its day labels. */
async function expectCalendarFitsNarrowViewport(page: Page) {
  await page.setViewportSize({ width: 320, height: 370 });
  const openCalendar = page.getByRole("button", { name: "Open calendar" });
  await openCalendar.click();
  const calendar = page.getByRole("dialog");
  await expect(calendar).toBeVisible();
  const clippedDays = await calendar
    .getByRole("group", { name: "Choose day" })
    .getByRole("button")
    .evaluateAll((days) =>
      days.flatMap((day) => {
        const label = document.createRange();
        label.selectNodeContents(day);

        const text = label.getBoundingClientRect();
        const button = day.getBoundingClientRect();

        return text.left < button.left || text.right > button.right
          ? [day.getAttribute("aria-label")]
          : [];
      }),
    );
  expect(clippedDays).toEqual([]);

  const bounds = await calendar.boundingBox();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320);
  expect(bounds?.y).toBeGreaterThanOrEqual(0);
  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(370);
  await calendar.getByRole("button", { name: "Previous month" }).focus();
  await page.screenshot({
    path: `${screenshotDirectory}/dark-320-calendar-200-percent.png`,
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
  await page.keyboard.press("Escape");
  await expect(openCalendar).toBeFocused();
}

test("Posts and Pages share aligned responsive layouts and keyboard navigation", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signInAsAdmin(page);

  const measuredWidths: Record<string, Bounds> = {};

  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });

    for (const screen of [
      { path: "/admin/posts", name: "posts-list", heading: "Posts" },
      { path: "/admin/pages", name: "pages-list", heading: "Pages" },
      {
        path: "/admin/posts/new",
        name: "posts-editor",
        heading: "Create Post",
      },
      {
        path: "/admin/pages/new",
        name: "pages-editor",
        heading: "Create Page",
      },
    ]) {
      const workspace = await expectResponsiveScreen(page, screen, width);

      if (width >= 1440) {
        measuredWidths[`${width}-${screen.name}`] = workspace;
      }
    }
  }

  expect(measuredWidths["1440-posts-list"]).toEqual(
    measuredWidths["1440-pages-list"],
  );
  expect(measuredWidths["1440-posts-editor"]).toEqual(
    measuredWidths["1440-pages-editor"],
  );

  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/admin/pages/new");
  const menuSettings = await openMobileMenusLink(page);
  await menuSettings.press("Enter");
  await expect(page).toHaveURL(/\/admin\/settings\/menus$/);
  await expect(
    page.getByRole("heading", { name: "Menus", exact: true }),
  ).toBeVisible();

  await page.goto("/admin/pages/new");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.screenshot({
    path: `${screenshotDirectory}/dark-320-pages-editor-200-percent.png`,
    fullPage: true,
    animations: "disabled",
  });
  await expectNoOverflow(page);

  await expectCalendarFitsNarrowViewport(page);
});
