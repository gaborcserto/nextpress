import { expect, test, type Locator, type Page } from "@playwright/test";

const desktop = { width: 1440, height: 1000 };

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error("Expected the element to be rendered");
  }

  return box;
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(overflow, `Horizontal overflow at ${page.url()}`).toBeLessThanOrEqual(
    1,
  );
}

test("Taxonomy places the section switch before search, all at the same control height", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await signIn(page);
  await page.goto("/admin/taxonomy");

  const toolbar = page.locator("form.admin-filter-toolbar");
  const sections = await boxOf(toolbar.locator("nav").first());
  const search = await boxOf(toolbar.getByRole("searchbox"));
  const usage = await boxOf(toolbar.getByRole("combobox").first());

  expect(sections.x).toBeLessThan(search.x);
  expect(search.x).toBeLessThan(usage.x);
  expect(Math.round(sections.height)).toBe(Math.round(search.height));
  expect(Math.round(usage.height)).toBe(Math.round(search.height));
  await expectNoOverflow(page);
});

test("Media toolbar stays on one row with matching control heights and uniform tiles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  await page.goto("/admin/media");

  const toolbar = page.locator("form.admin-filter-toolbar");
  const controls = toolbar.locator(":scope > *");
  const count = await controls.count();
  const tops = new Set<number>();

  for (let index = 0; index < count; index += 1) {
    tops.add(Math.round((await boxOf(controls.nth(index))).y));
  }

  expect(tops.size, "toolbar controls wrap onto a second row").toBe(1);

  const viewToggle = await boxOf(toolbar.locator('[role="group"]').last());
  const search = await boxOf(toolbar.getByRole("searchbox").first());

  expect(Math.round(viewToggle.height)).toBeLessThanOrEqual(
    Math.round(search.height),
  );

  const tiles = page.locator('[class*="assetGrid"] > *');
  const sizes = new Set<string>();

  for (let index = 0; index < (await tiles.count()); index += 1) {
    const box = await boxOf(tiles.nth(index));
    sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`);
  }

  expect(sizes.size, "media cards and the upload tile differ in size").toBe(1);
  await expectNoOverflow(page);
});

test("Home page featured panels keep identical widths, stack vertically, and do not shift in either mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await page.goto("/admin/homepage");
  await expect(page).toHaveURL(/\/admin\/pages\/[^/]+$/);

  // Document details is first; the two featured panels follow it in the main column.
  const panels = page.locator("main section.admin-surface").nth(0);
  const carousel = page.locator("main section.admin-surface").nth(1);
  const featured = page.locator("main section.admin-surface").nth(2);
  await expect(featured).toBeVisible();

  const carouselBox = await boxOf(carousel);
  const featuredBox = await boxOf(featured);
  const detailsBox = await boxOf(panels);

  expect(Math.round(carouselBox.width)).toBe(Math.round(featuredBox.width));
  expect(Math.round(carouselBox.x)).toBe(Math.round(featuredBox.x));
  expect(featuredBox.y).toBeGreaterThan(carouselBox.y + carouselBox.height - 1);
  expect(Math.round(carouselBox.width)).toBe(Math.round(detailsBox.width));

  const modeControl = carousel
    .locator('[role="group"][aria-label]')
    .filter({
      has: page.getByRole("button", { name: /^(Manual|Kézi)$/ }),
    })
    .first();
  const modeX = (await boxOf(modeControl)).x;
  const modeGroupButton = modeControl.getByRole("button", {
    name: /^(Manual|Kézi)$/,
  });

  await modeGroupButton.click();
  await expect(modeGroupButton).toHaveAttribute("aria-pressed", "true");
  expect(Math.round((await boxOf(modeControl)).x)).toBe(Math.round(modeX));
  expect(Math.round((await boxOf(carousel)).width)).toBe(
    Math.round(carouselBox.width),
  );
  await expectNoOverflow(page);
});

test("Settings General uses two independent columns and Authentication an asymmetric split", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await signIn(page);
  await page.goto("/admin/settings");

  const columns = page.locator(".admin-settings-column");
  await expect(columns).toHaveCount(2);
  const left = await boxOf(columns.nth(0));
  const right = await boxOf(columns.nth(1));

  expect(left.x).toBeLessThan(right.x);
  expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);

  const accountDefaults = await boxOf(page.locator('[data-slot="account"]'));
  const oauth = await boxOf(page.locator('[data-slot="oauth"]'));

  expect(Math.abs(accountDefaults.width - oauth.width)).toBeLessThanOrEqual(1);
  await expectNoOverflow(page);
});

test("Admin editors and settings do not overflow on phone-width screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);

  for (const path of [
    "/admin/settings",
    "/admin/taxonomy",
    "/admin/media",
    "/admin/homepage",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expectNoOverflow(page);
  }
});
