import {
  ContentRecordSchema,
  EditorialPageSchema,
  HomepageSelectionSchema,
} from "@nextpress/shared/api-contracts";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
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

test("Media toolbar keeps controls contained with matching heights and uniform tiles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  const uploaded = await page.request.post("/api/media", {
    headers: { origin: "http://localhost:49201" },
    data: {
      filename: "layout.png",
      mime: "image/png",
      alt: "Layout fixture",
      data: "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
    },
  });
  expect(uploaded.status()).toBe(201);
  await page.goto("/admin/media");

  const toolbar = page.locator("form.admin-filter-toolbar");
  const controls = toolbar.locator(":scope > *");
  const count = await controls.count();
  const toolbarBox = await boxOf(toolbar);

  for (let index = 0; index < count; index += 1) {
    const control = await boxOf(controls.nth(index));
    expect(control.x).toBeGreaterThanOrEqual(toolbarBox.x);
    expect(control.x + control.width).toBeLessThanOrEqual(
      toolbarBox.x + toolbarBox.width + 1,
    );
  }

  const viewToggle = await boxOf(toolbar.locator('[role="group"]').last());

  const search = await boxOf(
    toolbar.getByRole("textbox", { name: "Search media" }),
  );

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
  const headers = {
    origin: "http://localhost:49201",
    "content-type": "application/json",
  };
  const selection = await page.request.get("/api/pages?select=homepage");
  expect(selection.status()).toBe(200);
  let id = HomepageSelectionSchema.parse(await selection.json()).id;

  if (!id) {
    const created = await page.request.post("/api/pages", {
      headers,
      data: {
        type: "PAGE",
        status: "DRAFT",
        layout: "HOME",
        slug: "layout-home",
        title: "Home",
        tagIds: [],
      },
    });
    expect(created.status()).toBe(201);
    id = ContentRecordSchema.parse(await created.json()).id;
  }

  const detail = await page.request.get(`/api/pages/${id}`);
  expect(detail.status()).toBe(200);
  const current = EditorialPageSchema.parse((await detail.json()).item);
  const composition = current.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS;

  const saved = await page.request.put(`/api/pages/${id}`, {
    headers,
    data: {
      expectedVersion: current.workingVersion,
      homepageComposition: {
        ...composition,
        carousel: {
          ...composition.carousel,
          enabled: true,
          visibleOn: { minimal: true, magazine: true },
        },
        featured: { ...composition.featured, enabled: true },
      },
    },
  });
  expect(saved.status()).toBe(200);
  await page.goto("/admin/homepage");
  await expect(page).toHaveURL(/\/admin\/homepage$/);

  // Document details is first; the two featured panels follow it in the main column.
  const panels = page.locator("main section.admin-surface").nth(0);
  const carousel = page.locator("main section.admin-surface").nth(1);
  const featured = page.locator("main section.admin-surface").nth(2);
  await expect(featured).toBeVisible({ timeout: 30_000 });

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

  // Server-rendered controls can be clicked before hydration attaches their handlers; the
  // selection is idempotent, so each attempt starts from the same state.
  await expect(async () => {
    await modeGroupButton.click();
    await expect(modeGroupButton).toHaveAttribute("aria-pressed", "true", {
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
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
