import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { MediaAssetSchema } from "@nextpress/shared/media";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import sharp from "sharp";

import { expectSegmentedControlReady } from "./admin-design-support";
import {
  bounds,
  expectCenteredIcon,
  headers,
  png,
  signIn,
  web,
} from "./media-library.support";

test.setTimeout(120_000);

type MediaToolbar = {
  toolbar: Locator;
  search: Locator;
  submit: Locator;
  fileType: Locator;
  sortField: Locator;
  view: Locator;
  list: Locator;
  grid: Locator;
};

/** Opens the media library in list view and returns its toolbar controls. */
async function openMediaToolbar(page: Page): Promise<MediaToolbar> {
  const search = page.getByRole("textbox", { name: "Search media" });
  const toolbar = page
    .locator("form.admin-filter-toolbar")
    .filter({ has: search });
  const submit = toolbar.getByRole("button", { name: "Search", exact: true });
  const fileType = toolbar.getByRole("combobox", { name: "Original format" });
  const sort = toolbar.getByRole("group", { name: "Sort by" });
  const sortField = sort.getByRole("combobox");
  const view = toolbar.getByRole("group", { name: "View" });
  const list = view.getByRole("button", { name: "List" });
  const grid = view.getByRole("button", { name: "Grid" });

  // Server markup ignores clicks until React attaches the segment handlers, so wait for hydration first.
  await expectSegmentedControlReady(view);
  await list.click();
  await expect(list).toHaveAttribute("aria-pressed", "true");

  return { toolbar, search, submit, fileType, sortField, view, list, grid };
}

/** At one width the groups keep their alignment, padding and wrapping, and the page never overflows. */
async function expectToolbarAtWidth(
  page: Page,
  controls: MediaToolbar,
  width: number,
) {
  const { toolbar, search, submit, fileType, sortField, view, grid, list } =
    controls;
  await page.setViewportSize({ width, height: 1000 });

  const bar = await bounds(toolbar);
  const input = await bounds(search);
  const searchButton = await expectCenteredIcon(submit);
  const typeSelect = await bounds(fileType);
  const order = await bounds(sortField);
  const viewBounds = await bounds(view);
  const gridButton = await expectCenteredIcon(grid, { square: false });
  const listButton = await expectCenteredIcon(list, { square: false });

  const padding = await toolbar.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).paddingInlineEnd),
  );

  expect(searchButton.x).toBeGreaterThan(input.x);
  expect(searchButton.right).toBeLessThan(input.right);
  expect(searchButton.y).toBeGreaterThan(input.y);
  expect(searchButton.bottom).toBeLessThan(input.bottom);
  expect(typeSelect.height).toBe(order.height);
  expect(gridButton.y).toBe(listButton.y);
  expect(gridButton.y).toBeGreaterThanOrEqual(Math.max(typeSelect.y, order.y));
  expect(bar.right - viewBounds.right).toBeCloseTo(padding, 0);

  for (const control of [input, typeSelect, order, gridButton, listButton]) {
    expect(control.x).toBeGreaterThanOrEqual(bar.x + padding - 1);
    expect(control.right).toBeLessThanOrEqual(bar.right - padding + 1);
  }

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(width);

  if (width >= 1440) {
    expect(input.y).toBeCloseTo(viewBounds.y, 0);
    expect(input.width).toBeLessThan(bar.width / 2);
  }

  if (width === 768) {
    expect(typeSelect.y).toBeCloseTo(order.y, 0);
    expect(viewBounds.y).toBeCloseTo(order.y, 0);
  }

  if (width <= 768) {
    expect(input.width).toBeCloseTo(bar.width - 2 * padding, 0);
    expect(order.y).toBeGreaterThan(input.y);
  }
}

/** The localized touch toolbar in dark mode keeps its labels, height and row alignment at a phone width. */
async function expectDarkHungarianTouchToolbar(page: Page, browser: Browser) {
  const touch = await browser.newContext({
    viewport: { width: 440, height: 900 },
    hasTouch: true,
    colorScheme: "dark",
    locale: "hu-HU",
  });

  try {
    await touch.addCookies([
      ...(await page.context().cookies()),
      { name: "theme", value: "dark", url: "http://localhost:49201" },
      { name: "admin-locale", value: "hu", url: "http://localhost:49201" },
    ]);
    const localized = await touch.newPage();
    await localized.goto("http://localhost:49201/admin/media");

    const mediaToolbar = localized.locator("form.admin-filter-toolbar");
    const searchInput = mediaToolbar.locator('input[name="q"]');
    await expect(searchInput).toHaveAttribute(
      "aria-label",
      "Keresés a médiatárban",
    );
    await expect(localized.locator("html")).toHaveCSS("color-scheme", "dark");
    const localizedSort = mediaToolbar.getByRole("group", { name: "Rendezés" });
    const localizedView = mediaToolbar.getByRole("group", { name: "Nézet" });

    const select = await bounds(localizedSort.getByRole("combobox"));
    const order = await bounds(mediaToolbar.getByRole("combobox").first());

    const firstView = await expectCenteredIcon(
      localizedView.getByRole("button").first(),
      {
        square: false,
      },
    );

    const lastView = await expectCenteredIcon(
      localizedView.getByRole("button").last(),
      {
        square: false,
      },
    );

    expect(order.height).toBe(44);
    expect(select.height).toBe(order.height);
    expect(select.y).toBeCloseTo(order.y, 0);
    expect(firstView.y).toBe(lastView.y);
    expect(firstView.y).toBeGreaterThanOrEqual(order.y);
    expect(
      await localized.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(440);
  } finally {
    await touch.close();
  }
}

/** The shared list filters stay compact on desktop and fill the row on phones, on every list page. */
async function expectSharedFilterSearches(page: Page) {
  for (const path of ["posts", "pages", "taxonomy", "users"]) {
    await page.goto("/admin/" + path);
    const filters = page.locator("form.admin-list-toolbar");
    const field = filters.getByRole("searchbox");
    const searchAction = filters.getByRole("button", { name: "Submit search" });

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });

      const bar = await bounds(filters);
      const input = await bounds(field);

      const padding = await filters.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).paddingInlineEnd),
      );

      if (width === 390) {
        expect(input.width).toBeCloseTo(bar.width - 2 * padding, 0);
      } else {
        expect(input.width).toBeLessThan(bar.width / 2);
        expect(input.x).toBeGreaterThanOrEqual(bar.x + padding);
        expect(input.right).toBeLessThanOrEqual(bar.right - padding);
      }

      if (path !== "users") {
        const submit = await expectCenteredIcon(searchAction);
        expect(submit.right).toBeLessThan(input.right);
        expect(submit.y).toBeGreaterThan(input.y);
        expect(submit.bottom).toBeLessThan(input.bottom);
      }

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
}

test("keeps Media Library toolbar groups aligned at available panel widths", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await page.goto("/admin/media");
  const controls = await openMediaToolbar(page);

  for (const width of [320, 375, 390, 440, 768, 1024, 1440, 1920]) {
    await test.step(`Media toolbar at ${width}px`, async () => {
      await expectToolbarAtWidth(page, controls, width);
    });
  }

  await test.step("Dark Hungarian touch toolbar at 440px", () =>
    expectDarkHungarianTouchToolbar(page, browser));
  await test.step("Shared filter searches stay compact and fill their mobile row", () =>
    expectSharedFilterSearches(page));
});

test("applies a Media Library view choice only after the toolbar hydrates", async ({
  page,
}) => {
  await signIn(page);

  let releaseScripts: () => void = () => undefined;
  const scriptsReleased = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  await page.route("**/_next/static/**", async (route) => {
    if (route.request().resourceType() !== "script") {
      await route.continue();

      return;
    }

    await scriptsReleased;
    await route.continue();
  });

  try {
    await page.goto("/admin/media", { waitUntil: "domcontentloaded" });
    const view = page
      .locator("form.admin-filter-toolbar")
      .getByRole("group", { name: "View" });
    const list = view.getByRole("button", { name: "List" });

    await expect(list).toBeVisible();
    await expect(view).not.toHaveAttribute("data-indicator-ready", "true");

    releaseScripts();
    await expectSegmentedControlReady(view);
    await list.click();
    await expect(list).toHaveAttribute("aria-pressed", "true");
  } finally {
    releaseScripts();
  }
});

test("recovers a failed library request and searches, sorts, filters, and paginates live results", async ({
  page,
}) => {
  await signIn(page);
  const prefix = `media-acceptance-${randomUUID()}`;
  const filenames = Array.from(
    { length: 26 },
    (_, index) => `${prefix}-${String(index).padStart(2, "0")}.png`,
  );
  let assets: { id: string; filename: string }[] = [];
  const fixtureScript = path.resolve("e2e/media-library-fixtures.ts");
  const tsxCli = path.resolve("node_modules/tsx/dist/cli.mjs");

  try {
    assets = JSON.parse(
      execFileSync(process.execPath, [tsxCli, fixtureScript, "seed", prefix], {
        encoding: "utf8",
        timeout: 60_000,
      }),
    ) as typeof assets;

    let failedFirstRequest = false;
    await page.route("**/api/media/library?*", async (route) => {
      if (!failedFirstRequest) {
        failedFirstRequest = true;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Temporary test outage" }),
        });

        return;
      }

      await route.continue();
    });

    await page.goto("/admin/media");
    await expect(
      page.getByRole("alert").filter({ hasText: "Unable to load media." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      page.getByRole("button", {
        name: new RegExp(`^${prefix}-\\d{2}\\.png`),
      }),
    ).toHaveCount(24);

    const search = page.getByRole("textbox", { name: "Search media" });
    await search.fill(prefix);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Original format" })
      .selectOption("image/png");
    await page.getByRole("combobox", { name: "Sort by" }).selectOption("name");

    const results = page.getByRole("button", {
      name: new RegExp(`^${prefix}`),
    });
    await expect(results).toHaveCount(24);
    await expect(results.first()).toContainText(filenames[0]);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(results).toHaveCount(2);
    await expect(results.first()).toContainText(filenames[24]);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(page).toHaveURL(/page=1/);
    await expect(results).toHaveCount(24);
  } finally {
    try {
      if (!page.isClosed()) {
        await page.unrouteAll({ behavior: "ignoreErrors" });

        for (const asset of assets) {
          const deletion = await page.request.delete(`/api/media/${asset.id}`, {
            headers,
          });
          expect(deletion.status()).toBe(200);
        }
      }
    } finally {
      execFileSync(
        process.execPath,
        [tsxCli, fixtureScript, "cleanup", prefix],
        { encoding: "utf8", timeout: 60_000 },
      );
    }
  }
});

test("uploads static and animated GIFs without autoplay in the library", async ({
  page,
}) => {
  await signIn(page);
  const still = await sharp(png).gif().toBuffer();
  const frames = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);

  const animated = await sharp(frames, {
    raw: { width: 1, height: 2, channels: 4, pageHeight: 1 },
  })
    .gif({ delay: [120, 230], loop: 2 })
    .toBuffer();

  await page.goto("/admin/media");
  await page
    .locator("#admin-editor-header-actions")
    .getByRole("button", { name: "Upload files", exact: true })
    .click();
  const uploads = ["still.gif", "moving.gif"].map((filename) =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/media") &&
        response.request().method() === "POST" &&
        response.request().postDataJSON().filename === filename,
      { timeout: 30_000 },
    ),
  );
  await page.getByLabel("Upload files", { exact: true }).setInputFiles([
    { name: "still.gif", mimeType: "image/gif", buffer: still },
    { name: "moving.gif", mimeType: "image/gif", buffer: animated },
  ]);

  for (const response of await Promise.all(uploads)) {
    expect(response.status()).toBe(201);
  }

  await expect(
    page.getByText("Uploaded 2 of 2 files", { exact: true }),
  ).toBeVisible();

  await page.getByLabel("Original format").selectOption("image/gif");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const moving = page.getByRole("button", {
    name: "GIF moving.gif Missing alt text",
    exact: true,
  });
  await expect(moving.locator("img")).toHaveCount(0);
  await moving.click();
  const details = page.getByRole("complementary", { name: "Media details" });
  await expect(details.locator("img")).toHaveCount(0);

  const delivered = page.waitForResponse(
    (response) =>
      /\/api\/media\/[a-f0-9-]+$/.test(response.url()) &&
      response.status() === 200,
  );
  await details.getByRole("button", { name: "Show GIF" }).click();
  const response = await delivered;
  const metadata = await sharp(await response.body(), {
    animated: true,
  }).metadata();

  expect(response.headers()["content-type"]).toBe("image/gif");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(metadata).toMatchObject({ pages: 2, delay: [120, 230], loop: 2 });
  await expect
    .poll(() =>
      details
        .locator("img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(1);
  await details.getByRole("button", { name: "Hide GIF" }).click();
  await expect(details.locator("img")).toHaveCount(0);
});

test("plays a GIF on demand in protected previews and revokes public delivery after deletion", async ({
  page,
  request,
}) => {
  await signIn(page);
  const gif = await sharp(png).gif().toBuffer();

  const upload = await page.request.post("/api/media", {
    headers,
    data: {
      data: gif.toString("base64"),
      mime: "image/gif",
      alt: "Gallery GIF",
    },
  });
  expect(upload.status()).toBe(201);
  const asset = MediaAssetSchema.parse(await upload.json());
  const source = `${web}/media/${asset.id}`;

  expect((await request.get(source)).status()).toBe(404);

  const created = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      layout: "GALLERY",
      status: "PUBLISHED",
      title: "GIF gallery",
      slug: "gif-gallery",
      galleryIds: [asset.id],
    },
  });
  expect(created.status()).toBe(201);
  const gallery = ContentRecordSchema.parse(await created.json());

  await page.goto(`/admin/pages/${gallery.id}`);
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  const playback = preview.getByRole("button", {
    name: /Show GIF.*Gallery GIF/,
  });
  await playback.scrollIntoViewIfNeeded();
  await playback.click();
  const image = preview.getByRole("img", { name: "Gallery GIF" });
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBe(4);

  await page.getByLabel("Unsaved live updates").uncheck();
  await expect(image.or(playback)).toBeVisible();
  await page.goto(`${web}/en/pages/${gallery.slug}`);
  await expect(page.getByRole("img", { name: "Gallery GIF" })).toHaveCount(0);
  await page.getByRole("button", { name: /Show GIF.*Gallery GIF/ }).click();
  await expect
    .poll(() =>
      page
        .getByRole("img", { name: "Gallery GIF" })
        .evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBe(4);
  expect((await request.get(source)).headers()["content-type"]).toBe(
    "image/gif",
  );

  expect(
    (
      await page.request.delete(`/api/pages/${gallery.id}`, { headers })
    ).status(),
  ).toBe(200);
  expect((await request.get(source)).status()).toBe(404);
});
