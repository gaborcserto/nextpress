import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import {
  MediaAssetSchema,
  MediaCollectionSchema,
  type MediaAsset,
} from "@nextpress/shared/media";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

test.setTimeout(120_000);

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
  "base64",
);
const web = "http://localhost:49200";
const headers = {
  origin: "http://localhost:49201",
  "content-type": "application/json",
};

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

/** Upload rows are the list items that offer removal from the upload list. */
function uploadRows(page: Page) {
  return page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: /^Remove from upload list / }),
  });
}

async function bounds(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error("Expected a visible toolbar control");
  }

  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

async function expectCenteredIcon(button: Locator) {
  const graphic = button.locator(":scope > svg");
  await expect(graphic).toHaveCount(1);
  await expect(button).not.toHaveAttribute("aria-busy");

  const [outer, icon, layout] = await Promise.all([
    bounds(button),
    bounds(graphic),
    button.evaluate((element) => {
      const { padding, flexShrink } = getComputedStyle(element);

      return { padding, flexShrink };
    }),
  ]);

  expect(layout).toEqual({ padding: "0px", flexShrink: "0" });
  expect(outer.width).toBe(outer.height);
  expect(icon.x).toBeGreaterThanOrEqual(outer.x);
  expect(icon.y).toBeGreaterThanOrEqual(outer.y);
  expect(icon.right).toBeLessThanOrEqual(outer.right);
  expect(icon.bottom).toBeLessThanOrEqual(outer.bottom);
  expect(icon.x + icon.width / 2).toBeCloseTo(outer.x + outer.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(outer.y + outer.height / 2, 0);

  return outer;
}

test("keeps Media Library toolbar groups aligned at available panel widths", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await page.goto("/admin/media");

  const search = page.getByRole("textbox", { name: "Search media" });
  const toolbar = page
    .locator("form.admin-filter-toolbar")
    .filter({ has: search });
  const submit = toolbar.getByRole("button", { name: "Search", exact: true });
  const fileType = toolbar.getByRole("combobox", { name: "Original format" });
  const sort = toolbar.getByRole("group", { name: "Sort by" });
  const sortField = sort.getByRole("combobox");
  const direction = sort.getByRole("button");
  const view = toolbar.getByRole("group", { name: "View" });
  const list = view.getByRole("button", { name: "List" });
  const grid = view.getByRole("button", { name: "Grid" });

  await list.click();
  await expect(list).toHaveAttribute("aria-pressed", "true");

  for (const width of [320, 375, 390, 440, 768, 1024, 1440, 1920]) {
    await test.step(`Media toolbar at ${width}px`, async () => {
      await page.setViewportSize({ width, height: 1000 });

      const bar = await bounds(toolbar);
      const input = await bounds(search);
      const searchButton = await expectCenteredIcon(submit);
      const typeSelect = await bounds(fileType);
      const order = await bounds(sortField);
      const orderButton = await expectCenteredIcon(direction);
      const gridButton = await expectCenteredIcon(grid);
      const listButton = await expectCenteredIcon(list);

      const padding = await toolbar.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).paddingInlineEnd),
      );

      expect(searchButton.x).toBeGreaterThan(input.x);
      expect(searchButton.right).toBeLessThan(input.right);
      expect(searchButton.y).toBeGreaterThan(input.y);
      expect(searchButton.bottom).toBeLessThan(input.bottom);
      expect(order.y).toBeCloseTo(orderButton.y, 0);
      expect(order.height).toBe(orderButton.height);
      expect(typeSelect.height).toBe(order.height);
      expect(gridButton.y).toBe(listButton.y);
      expect(gridButton.y).toBeGreaterThanOrEqual(
        Math.max(typeSelect.y, order.y),
      );
      expect(bar.right - listButton.right).toBeCloseTo(padding, 0);

      for (const control of [
        input,
        typeSelect,
        order,
        orderButton,
        gridButton,
        listButton,
      ]) {
        expect(control.x).toBeGreaterThanOrEqual(bar.x + padding - 1);
        expect(control.right).toBeLessThanOrEqual(bar.right - padding + 1);
      }

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);

      if (width >= 1440) {
        expect(input.y).toBeCloseTo(listButton.y, 0);
        expect(input.width).toBeLessThan(bar.width / 2);
      }

      if (width === 768) {
        expect(typeSelect.y).toBeCloseTo(order.y, 0);
        expect(gridButton.y).toBeCloseTo(order.y, 0);
      }

      if (width <= 768) {
        expect(input.width).toBeCloseTo(bar.width - 2 * padding, 0);
        expect(order.y).toBeGreaterThan(input.y);
      }
    });
  }

  await test.step("Dark Hungarian touch toolbar at 440px", async () => {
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
      const localizedSort = mediaToolbar.getByRole("group", {
        name: "Rendezés",
      });
      const localizedView = mediaToolbar.getByRole("group", {
        name: "Nézet",
      });

      const select = await bounds(localizedSort.getByRole("combobox"));
      const order = await expectCenteredIcon(localizedSort.getByRole("button"));

      const firstView = await expectCenteredIcon(
        localizedView.getByRole("button").first(),
      );

      const lastView = await expectCenteredIcon(
        localizedView.getByRole("button").last(),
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
  });

  await test.step("Shared filter searches stay compact and fill their mobile row", async () => {
    for (const path of ["posts", "pages", "taxonomy", "users"]) {
      await page.goto("/admin/" + path);
      const filters = page.locator("form.admin-list-toolbar");
      const field = filters.getByRole("searchbox");
      const searchAction = filters.getByRole("button", {
        name: "Submit search",
      });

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
          expect(input.x - bar.x).toBeCloseTo(padding, 0);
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
  });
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
  await page.getByLabel("Upload files").setInputFiles([
    { name: "still.gif", mimeType: "image/gif", buffer: still },
    { name: "moving.gif", mimeType: "image/gif", buffer: animated },
  ]);
  await expect(uploadRows(page).filter({ hasText: "· Uploaded" })).toHaveCount(
    2,
  );

  await page.getByLabel("Original format").selectOption("image/gif");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const moving = page.getByRole("button", {
    name: "GIF moving.gif",
    exact: true,
  });
  await expect(moving.locator("img")).toHaveCount(0);
  await moving.click();
  const details = page.getByRole("dialog", { name: "Media details" });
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

test("uploads media, edits metadata and browses the same assets on desktop and mobile", async ({
  page,
  browser,
  request,
}) => {
  await signIn(page);
  await page
    .getByRole("link", { name: "Media Library", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Media Library" }),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Upload files").setInputFiles([
    { name: "Árvíztűrő.png", mimeType: "image/png", buffer: png },
    { name: "Disposable.png", mimeType: "image/png", buffer: png },
    {
      name: "Invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("not an image"),
    },
  ]);

  await expect(uploadRows(page).filter({ hasText: "· Uploaded" })).toHaveCount(
    2,
  );
  await expect(
    page.getByText("Upload failed. Check the file or try again."),
  ).toBeVisible();
  await page.getByLabel("Search media").fill("Árvíztűrő");
  await page.getByLabel("Original format").selectOption("image/png");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page
    .getByRole("button", { name: /^Árvíztűrő\.png image\/png\b/ })
    .click();
  const details = page.getByRole("dialog", { name: "Media details" });
  await details.getByLabel("Alternative text").fill("Őszi táj");
  await details.getByLabel("Caption", { exact: true }).fill("Téli árnyék");
  await details
    .getByLabel("Description", { exact: true })
    .fill("Részletes leírás");
  await details.getByRole("button", { name: "Save metadata" }).click();
  await expect(details.getByText("Metadata saved.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Search media")).toHaveValue("Árvíztűrő");

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("heading", { name: "Media Library" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }

  const cookies = await page.context().cookies();

  const mobile = await browser.newContext({
    locale: "hu-HU",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
  });

  try {
    await mobile.addCookies([
      ...cookies,
      { name: "theme", value: "dark", url: "http://localhost:49201" },
    ]);
    const localized = await mobile.newPage();
    await localized.goto("http://localhost:49201/admin/media");
    await expect(
      localized.getByRole("heading", { name: "Médiatár" }),
    ).toBeVisible();
    await localized
      .getByRole("button", { name: "Árvíztűrő.png", exact: true })
      .press("Enter");
    await expect(localized.getByLabel("Helyettesítő szöveg")).toHaveValue(
      "Őszi táj",
    );
    await expect(localized.getByLabel("Képaláírás")).toHaveValue("Téli árnyék");
    expect(
      await localized.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  } finally {
    await mobile.close();
  }

  const anonymous = await request.get("/api/media/library");
  expect(anonymous.status()).toBe(401);
  await page.goto("/admin/media");
  await page
    .getByRole("button", { name: "Disposable.png", exact: true })
    .click();
  await details.getByRole("button", { name: "Delete asset" }).click();
  await page
    .getByRole("dialog", { name: "Delete this asset?" })
    .getByRole("button", { name: "Delete asset" })
    .click();
  await expect(page.getByText("Asset deleted.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Disposable.png", exact: true }),
  ).toHaveCount(0);
});

test("saves ordered Gallery images and a cover, previews unsaved changes and protects referenced assets", async ({
  page,
  request,
}) => {
  await signIn(page);
  const assets = await Promise.all(
    (["webp", "avif"] as const).map(async (format, index) => {
      const filename = `gallery-${index}.${format}`;
      const fixture = await sharp(png)
        .toFormat(format, { lossless: true })
        .toBuffer();

      const response = await page.request.post("/api/media", {
        headers,
        data: {
          data: fixture.toString("base64"),
          mime: `image/${format}`,
          filename,
          alt: `Gallery subject ${index + 1}`,
        },
      });
      expect(response.status()).toBe(201);

      return filename;
    }),
  );

  const collection = MediaCollectionSchema.parse(
    await (await page.request.get("/api/media/library?q=gallery-")).json(),
  );
  const first = collection.items.find((item) => item.filename === assets[0]);
  expect(first).toBeDefined();

  if (!first) {
    throw new Error("Missing fixture image");
  }

  const response = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      layout: "GALLERY",
      status: "PUBLISHED",
      title: "Media browser gallery",
      slug: "media-browser-gallery",
    },
  });
  expect(response.status()).toBe(201);
  const gallery = ContentRecordSchema.parse(await response.json());
  await page.goto(`/admin/pages/${gallery.id}`);
  const group = page.getByRole("group", { name: "Gallery images" });
  await group.getByRole("button", { name: "Choose images" }).click();
  const picker = page.getByRole("dialog", { name: "Choose images" });
  await picker.getByRole("button", { name: assets[0], exact: true }).click();
  await picker.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(group.getByRole("listitem")).toHaveCount(0);
  await group.getByRole("button", { name: "Choose images" }).click();
  await picker.getByRole("button", { name: assets[0], exact: true }).click();
  await picker.getByRole("button", { name: assets[1], exact: true }).click();
  await picker.getByRole("button", { name: "Use selection" }).click();
  await group
    .getByRole("button", { name: `Move up ${assets[1]}` })
    .press("Enter");
  await expect(group.getByRole("listitem").first()).toContainText(assets[1]);

  await page
    .getByRole("group", { name: "Cover image" })
    .getByRole("button", { name: "Select from Media Library" })
    .click();
  const cover = page.getByRole("dialog", { name: "Select from Media Library" });
  await cover.getByRole("button", { name: assets[0], exact: true }).click();
  await cover.getByRole("button", { name: "Use selection" }).click();

  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  const privateImage = preview.getByRole("img", { name: "Gallery subject 2" });
  await expect(privateImage).toBeVisible({ timeout: 30_000 });
  await privateImage.scrollIntoViewIfNeeded();
  await expect
    .poll(async () =>
      privateImage.evaluate(
        (canvas: HTMLCanvasElement) =>
          canvas.getContext("2d")?.getImageData(0, 0, 1, 1).data[0],
      ),
    )
    .toBe(255);
  expect((await request.get(`${web}/media/${first.id}`)).status()).toBe(404);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Page updated.", { exact: true })).toBeVisible();
  await page.getByLabel("Unsaved live updates").uncheck();
  await expect(
    preview.getByRole("img", { name: "Gallery subject 2" }),
  ).toBeVisible();
  expect(
    (await page.request.delete(`/api/media/${first.id}`, { headers })).status(),
  ).toBe(409);
  const publishedImage = await request.get(`${web}/media/${first.id}`);
  expect(publishedImage.status()).toBe(200);
  expect(publishedImage.headers()["content-type"]).toBe("image/webp");
  expect(publishedImage.headers()["cache-control"]).toBe("no-store");
  expect(
    (
      await request.get(
        `${web}/_next/image?url=%2Fmedia%2F${first.id}&w=640&q=75`,
      )
    ).status(),
  ).toBe(400);

  await page.reload();
  await expect(group.getByRole("listitem").first()).toContainText(assets[1]);

  for (const preset of ["minimal", "modern", "classic"]) {
    const appearance = await page.request.put(
      "/api/admin/settings/appearance",
      {
        headers,
        data: {
          websiteTemplate: "blog",
          stylePreset: preset,
          colorMode: preset === "modern" ? "dark" : "light",
        },
      },
    );
    expect(appearance.status()).toBe(200);
    await page.goto(`${web}/en/pages/${gallery.slug}`);
    await expect(page.locator("html")).toHaveAttribute(
      "data-style-preset",
      preset,
    );
    const images = page.locator("figure img");
    await expect(images).toHaveCount(2);
    await expect(images.first()).toHaveAttribute("alt", "Gallery subject 2");
    await expect(images.last()).toHaveAttribute("alt", "Gallery subject 1");
    await images.first().scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        images
          .first()
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(4);
  }
});

test("replaces and removes a post cover independently of a structured image", async ({
  page,
  request,
}) => {
  await signIn(page);

  const uploaded = new Map<string, string>();

  for (const filename of ["post-original.png", "post-replacement.png"]) {
    const upload = await page.request.post("/api/media", {
      headers,
      data: {
        filename,
        data: png.toString("base64"),
        mime: "image/png",
        alt:
          filename === "post-original.png"
            ? "Red rectangle"
            : "Replacement image",
      },
    });
    expect(upload.status()).toBe(201);
    uploaded.set(filename, MediaAssetSchema.parse(await upload.json()).id);
  }

  // Structured image blocks are edited in Content assets; new rich-text
  // images are inserted through the editor toolbar instead.
  const created = await page.request.post("/api/post", {
    headers,
    data: {
      type: "POST",
      title: "Media browser post",
      slug: "media-browser-post",
      status: "PUBLISHED",
      pageDocument: {
        version: 1,
        blocks: [
          {
            id: "content-image",
            version: 1,
            type: "image",
            props: { mediaId: uploaded.get("post-original.png"), alt: "" },
          },
        ],
      },
    },
  });
  expect(created.status()).toBe(201);
  const post = ContentRecordSchema.parse(await created.json());
  await page.goto(`/admin/posts/${post.id}`);
  const cover = page.getByRole("group", { name: "Cover image" });
  const picker = page.getByRole("dialog", {
    name: "Select from Media Library",
  });
  const save = page.getByRole("button", { name: "Save changes" });
  await cover
    .getByRole("button", { name: "Select from Media Library" })
    .click();
  await picker
    .getByRole("button", { name: "post-original.png", exact: true })
    .click();
  await picker.getByRole("button", { name: "Use selection" }).click();
  await save.click();
  await expect(page.getByText("Post updated.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(cover.getByRole("img", { name: "Red rectangle" })).toBeVisible();

  await cover
    .getByRole("button", { name: "Select from Media Library" })
    .click();
  await picker
    .getByRole("button", { name: "post-replacement.png", exact: true })
    .click();
  await picker.getByRole("button", { name: "Use selection" }).click();
  await expect(
    cover.getByRole("img", { name: "Replacement image" }),
  ).toBeVisible();
  await page
    .getByRole("group", { name: "Content assets" })
    .getByRole("textbox", { name: "Alternative text" })
    .fill("Context-specific red shape");
  await save.click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Saved$/ }),
  ).toBeVisible();
  await page.reload();
  await expect(
    cover.getByRole("img", { name: "Replacement image" }),
  ).toBeVisible();
  await cover.getByRole("button", { name: "Remove reference" }).click();
  await save.click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Saved$/ }),
  ).toBeVisible();
  await page.reload();
  await expect(cover.getByRole("img")).toHaveCount(0);

  const assets = MediaCollectionSchema.parse(
    await (
      await page.request.get("/api/media/library?q=post-replacement.png")
    ).json(),
  );
  expect(assets.items).toHaveLength(1);
  const content = await request.get(`${web}/en/posts/${post.slug}`);
  expect(content.status()).toBe(200);
  await page.goto(`${web}/en/posts/${post.slug}`);
  await expect(
    page.getByRole("img", { name: "Context-specific red shape" }),
  ).toBeVisible();
});

test("keeps the media details dialog modal and restores focus and scrolling on Escape", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/media");
  await page
    .getByLabel("Upload files")
    .setInputFiles([
      { name: "modal-lifecycle.png", mimeType: "image/png", buffer: png },
    ]);
  const trigger = page.getByRole("button", {
    name: "modal-lifecycle.png",
    exact: true,
  });
  await expect(trigger).toBeVisible();
  await page.setViewportSize({ width: 390, height: 480 });
  await trigger.scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => window.scrollY);

  const overflowBefore = await page.evaluate(
    () => getComputedStyle(document.documentElement).overflow,
  );

  await trigger.focus();
  await page.keyboard.press("Enter");

  const details = page.getByRole("dialog", { name: "Media details" });
  await expect(details).toBeVisible();
  expect(
    await details.evaluate((dialog) => ({
      modal: dialog.matches(":modal"),
      focusInside: dialog.contains(document.activeElement),
      rootOverflow: getComputedStyle(document.documentElement).overflow,
      // The backdrop hit-tests as the dialog, so background controls are unreachable.
      backgroundHit: document.elementFromPoint(2, 2) === dialog,
    })),
  ).toEqual({
    modal: true,
    focusInside: true,
    rootOverflow: "hidden",
    backgroundHit: true,
  });

  for (let step = 0; step < 12; step++) {
    await page.keyboard.press("Tab");
    expect(
      await details.evaluate(
        (dialog) =>
          dialog.contains(document.activeElement) ||
          document.activeElement === document.body,
      ),
    ).toBe(true);
  }

  await page.keyboard.press("Escape");

  await expect(details).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(
    await page.evaluate(() => ({
      scrollY: window.scrollY,
      overflow: getComputedStyle(document.documentElement).overflow,
    })),
  ).toEqual({ scrollY: scrollBefore, overflow: overflowBefore });
});

test("views gallery images in the shared lightbox in Admin and on the published page", async ({
  page,
  request,
}) => {
  await signIn(page);
  const fixtures = [
    { name: "lightbox-landscape.png", format: "png", width: 960, height: 540 },
    { name: "lightbox-portrait.jpg", format: "jpeg", width: 360, height: 720 },
    { name: "lightbox-tiny.png", format: "png", width: 120, height: 90 },
  ] as const;
  const assets: MediaAsset[] = [];

  for (const [index, fixture] of fixtures.entries()) {
    const data = await sharp({
      create: {
        width: fixture.width,
        height: fixture.height,
        channels: 3,
        background: { r: 40 + index * 80, g: 90, b: 160 },
      },
    })
      .toFormat(fixture.format)
      .toBuffer();

    const response = await page.request.post("/api/media", {
      headers,
      data: {
        data: data.toString("base64"),
        mime: `image/${fixture.format}`,
        filename: fixture.name,
        alt: `Lightbox subject ${index + 1}`,
      },
    });
    expect(response.status()).toBe(201);
    assets.push(MediaAssetSchema.parse(await response.json()));
  }

  const created = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      layout: "GALLERY",
      status: "PUBLISHED",
      title: "Lightbox gallery",
      slug: "lightbox-gallery",
    },
  });
  expect(created.status()).toBe(201);
  const gallery = ContentRecordSchema.parse(await created.json());
  await page.goto(`/admin/pages/${gallery.id}`);
  const group = page.getByRole("group", { name: "Gallery images" });
  await group.getByRole("button", { name: "Choose images" }).click();
  const picker = page.getByRole("dialog", { name: "Choose images" });

  for (const fixture of fixtures) {
    await picker
      .getByRole("button", { name: fixture.name, exact: true })
      .click();
  }

  await picker.getByRole("button", { name: "Use selection" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Page updated.", { exact: true })).toBeVisible();

  const view = group.getByRole("button", {
    name: `View image ${fixtures[1].name}`,
  });
  await view.click();
  const adminViewer = page.getByRole("dialog", { name: "Image viewer" });
  await expect(adminViewer.getByText("Image 2 of 3")).toBeVisible();
  await expect(
    adminViewer.getByRole("button", { name: "Close image viewer" }),
  ).toBeFocused();
  await expect(
    adminViewer.getByRole("img", { name: "Lightbox subject 2" }),
  ).toHaveJSProperty("complete", true);
  expect(
    await adminViewer
      .getByRole("img", { name: "Lightbox subject 2" })
      .evaluate(
        (image: HTMLImageElement) => new URL(image.currentSrc).pathname,
      ),
  ).toMatch(new RegExp(`^/api/media/${assets[1].id}(/variants/\\w+)?$`));
  await page.keyboard.press("ArrowRight");
  await expect(adminViewer.getByText("Image 3 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(adminViewer).toBeHidden();
  await expect(view).toBeFocused();

  // MED-C03: a thumbnail-sized PNG has no derivative; the API answers with
  // its canonical bytes and the Web proxy now forwards them.
  const thumbnail = await request.get(
    `${web}/media/${assets[2].id}/variants/thumbnail`,
  );
  expect(thumbnail.status()).toBe(200);
  expect(thumbnail.headers()["content-type"]).toBe("image/png");
  expect(thumbnail.headers()["x-content-type-options"]).toBe("nosniff");
  expect(thumbnail.headers()["cache-control"]).toBe("no-store");
  expect(
    (await request.get(`${web}/media/${assets[2].id}/variants/large`)).status(),
  ).toBe(404);

  await page.goto(`${web}/en/pages/${gallery.slug}`);
  const opener = page.getByRole("link", { name: "Lightbox subject 1" });
  await expect(opener).toHaveAttribute("href", `/media/${assets[0].id}`);
  await opener.click();
  const viewer = page.getByRole("dialog", { name: "Image viewer" });
  const current = viewer.getByRole("img", { name: "Lightbox subject 1" });
  await expect(viewer.getByText("Image 1 of 3")).toBeVisible();
  await expect
    .poll(() =>
      current.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  // The 960 px original has no `large` derivative, so it is the widest
  // candidate after the completed derivatives; all stay on the public proxy.
  await expect(current).toHaveAttribute(
    "srcset",
    [
      ...["thumbnail 160w", "small 320w", "medium 640w"].map(
        (candidate) => `/media/${assets[0].id}/variants/${candidate}`,
      ),
      `/media/${assets[0].id} 960w`,
    ].join(", "),
  );

  const strip = viewer.getByRole("navigation", { name: "Thumbnails" });
  await strip.getByRole("button", { name: "Image 3 of 3" }).click();
  await expect(
    viewer.getByRole("img", { name: "Lightbox subject 3" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("Image 1 of 3")).toBeVisible();
  await viewer.getByRole("button", { name: "Thumbnails" }).click();
  await expect(strip).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(opener).toBeFocused();

  await page.goto(`${web}/hu/pages/${gallery.slug}`);
  await page.getByRole("link", { name: "Lightbox subject 2" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Képnézegető" })
      .getByText("2. kép 3 közül"),
  ).toBeVisible();
});
