import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import {
  MediaAssetSchema,
  MediaCollectionSchema,
} from "@nextpress/shared/media";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type FrameLocator,
  type Page,
} from "@playwright/test";
import sharp from "sharp";

import { headers, png, signIn, web } from "./media-library.support";

test.setTimeout(120_000);

async function uploadMixedFiles(page: Page) {
  await page
    .locator("#admin-editor-header-actions")
    .getByRole("button", { name: "Upload files", exact: true })
    .click();
  await page.getByLabel("Upload files", { exact: true }).setInputFiles([
    { name: "Árvíztűrő.png", mimeType: "image/png", buffer: png },
    { name: "Disposable.png", mimeType: "image/png", buffer: png },
    {
      name: "Invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("not an image"),
    },
  ]);

  await expect(
    page.getByText(
      "Uploaded 2 of 3 files. Check the upload list for details.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Upload failed. Check the file or try again."),
  ).toBeVisible();
}

/** Edits the uploaded image's metadata, checks the viewer, and closes the details dialog. */
async function editMetadataAndView(page: Page) {
  await page.getByLabel("Search media").fill("Árvíztűrő");
  await page.getByLabel("Original format").selectOption("image/png");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page
    .getByRole("button", { name: /^Árvíztűrő\.png image\/png\b/ })
    .click();
  const details = page.getByRole("complementary", { name: "Media details" });
  await details
    .getByLabel("Display title", { exact: true })
    .fill("Seasonal garden");
  await details.getByLabel("Alternative text").fill("Őszi táj");
  await details.getByLabel("Caption", { exact: true }).fill("Téli árnyék");
  await details
    .getByLabel("Description", { exact: true })
    .fill("Részletes leírás");
  await details.getByRole("button", { name: "Save metadata" }).click();
  await expect(details.getByText("Metadata saved.")).toBeVisible();
  const mediaViewerButton = details.getByRole("button", {
    name: "View image",
    exact: true,
  });
  await mediaViewerButton.click();
  const mediaViewer = page.getByRole("dialog", { name: "Image viewer" });
  await expect(mediaViewer).toBeVisible();
  await expect(mediaViewer.getByText("4 × 2 px")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(mediaViewer).toBeHidden();
  await expect(mediaViewerButton).toBeFocused();
  await page
    .getByRole("dialog", { name: "Media details" })
    .getByRole("button", { name: "Close dialog" })
    .click();
  await expect(details).toHaveCount(0);

  return details;
}

/** The library keeps its title and does not overflow horizontally from phone to desktop widths. */
async function expectResponsiveLibrary(page: Page) {
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Seasonal garden/ }),
  ).toBeVisible();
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
}

/** A dark, Hungarian phone session sees the same asset with its localized details. */
async function expectLocalizedMobileDetails(page: Page, browser: Browser) {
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
      .getByRole("button", { name: /Seasonal garden/ })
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
}

test("@critical uploads media, edits metadata and browses the same assets on desktop and mobile", async ({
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
  await uploadMixedFiles(page);
  const details = await editMetadataAndView(page);
  await expectResponsiveLibrary(page);
  await expectLocalizedMobileDetails(page, browser);

  const anonymous = await request.get("/api/media/library");
  expect(anonymous.status()).toBe(401);
  await page.goto("/admin/media");
  await page.getByRole("button", { name: /Seasonal garden/ }).click();
  await details.getByRole("button", { name: "Delete asset" }).click();
  await page
    .getByRole("dialog", { name: "Delete this asset?" })
    .getByRole("button", { name: "Delete asset" })
    .click();
  await expect(page.getByText("Asset deleted.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Seasonal garden/ }),
  ).toHaveCount(0);
});

/** Uploads two gallery fixtures in different formats and returns their filenames. */
async function uploadGalleryFixtures(page: Page) {
  return Promise.all(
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
}

/** Looks up the uploaded fixtures by filename, failing if the library does not list them. */
async function findGalleryFixtures(page: Page, assets: string[]) {
  const collection = MediaCollectionSchema.parse(
    await (await page.request.get("/api/media/library?q=gallery-")).json(),
  );
  const first = collection.items.find((item) => item.filename === assets[0]);
  const second = collection.items.find((item) => item.filename === assets[1]);

  if (!first || !second) {
    throw new Error("Missing fixture image");
  }

  return { first, second };
}

/** Moves the second fixture into a folder, so the picker must navigate to find it. */
async function moveSecondFixtureToFolder(
  page: Page,
  second: { id: string },
  folderName: string,
) {
  const folderResponse = await page.request.post("/api/media/folders", {
    headers,
    data: { name: folderName },
  });
  expect(folderResponse.status()).toBe(201);
  const folder = (await folderResponse.json()) as { id: string };

  const folderMove = await page.request.post("/api/media/folders/move", {
    headers,
    data: { ids: [second.id], folderId: folder.id },
  });
  expect(folderMove.status()).toBe(200);
}

/** Creates a published gallery page and opens its editor. */
async function openNewGalleryPage(page: Page) {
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

  return gallery;
}

/** Picks two images across folders, cancels once to prove nothing was kept, then orders them. */
async function chooseAndOrderGalleryImages(
  page: Page,
  assets: string[],
  folderName: string,
) {
  const group = page.getByRole("group", { name: "Gallery images" });
  await group.getByRole("button", { name: "Choose images" }).click();
  const picker = page.getByRole("dialog", { name: "Choose images" });
  await picker.getByRole("button", { name: assets[0], exact: true }).click();
  await picker.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(group.getByRole("listitem")).toHaveCount(0);
  await group.getByRole("button", { name: "Choose images" }).click();
  await picker.getByRole("button", { name: assets[0], exact: true }).click();
  await picker.getByRole("button", { name: folderName }).click();
  await expect(
    picker.getByRole("status").filter({ hasText: "Selected" }),
  ).toContainText("Selected 1 / 48");
  await picker.getByRole("button", { name: assets[1], exact: true }).click();
  await picker
    .getByRole("navigation", { name: "Folder navigation" })
    .getByRole("button", { name: "All media", exact: true })
    .click();
  await picker
    .getByRole("group", { name: "View" })
    .getByRole("button", { name: "List", exact: true })
    .click();
  await expect(
    picker.getByRole("status").filter({ hasText: "Selected" }),
  ).toContainText("Selected 2 / 48");
  await picker.getByRole("button", { name: "Use selection" }).click();
  await group
    .getByRole("button", { name: `Move up ${assets[1]}` })
    .press("Enter");
  await expect(group.getByRole("listitem").first()).toContainText(assets[1]);

  return group;
}

/** Chooses the cover from the library. */
async function chooseGalleryCover(page: Page, asset: string) {
  await page
    .getByRole("group", { name: "Cover image" })
    .getByRole("button", { name: "Choose from library" })
    .click();
  const cover = page.getByRole("dialog", { name: "Select from Media Library" });
  await cover.getByRole("button", { name: asset, exact: true }).click();
  await cover.getByRole("button", { name: "Use selection" }).click();
}

/** Unsaved changes show in the live preview, while the private asset stays unpublished. */
async function expectUnsavedPreview(
  page: Page,
  request: APIRequestContext,
  firstId: string,
) {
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
  expect((await request.get(`${web}/media/${firstId}`)).status()).toBe(404);

  return preview;
}

/** Saving publishes the gallery; the image is then served publicly and the referenced asset cannot be deleted. */
async function expectSavedGalleryPublished(
  page: Page,
  request: APIRequestContext,
  preview: FrameLocator,
  firstId: string,
) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Page updated.", { exact: true })).toBeVisible();
  await page.getByLabel("Unsaved live updates").uncheck();
  await expect(
    preview.getByRole("img", { name: "Gallery subject 2" }),
  ).toBeVisible();
  expect(
    (await page.request.delete(`/api/media/${firstId}`, { headers })).status(),
  ).toBe(409);
  const publishedImage = await request.get(`${web}/media/${firstId}`);
  expect(publishedImage.status()).toBe(200);
  expect(publishedImage.headers()["content-type"]).toBe("image/webp");
  expect(publishedImage.headers()["cache-control"]).toBe("no-store");
  expect(
    (
      await request.get(
        `${web}/_next/image?url=%2Fmedia%2F${firstId}&w=640&q=75`,
      )
    ).status(),
  ).toBe(400);
}

/** Both public templates render the gallery in the saved order at the expected size. */
async function expectGalleryOnEveryTemplate(page: Page, slug: string) {
  for (const template of ["minimal", "magazine"] as const) {
    const appearance = await page.request.put(
      "/api/admin/settings/appearance",
      {
        headers,
        data: {
          websiteTemplate: template,
          templateSettings: DEFAULT_APPEARANCE.templateSettings,
          colorMode: "light",
        },
      },
    );
    expect(appearance.status()).toBe(200);
    await page.goto(`${web}/en/pages/${slug}`);
    await expect(page.locator("html")).toHaveAttribute(
      "data-website-template",
      template,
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
}

/** The asset's details list the gallery as a reference, so deleting it stays disabled. */
async function expectGalleryReferences(
  page: Page,
  asset: string,
  gallery: { id: string },
) {
  await page.goto(`/admin/media?q=${encodeURIComponent(asset)}`);
  await page.getByRole("button", { name: asset, exact: true }).click();
  const mediaDetails = page.getByRole("complementary", {
    name: "Media details",
  });
  const galleryReference = mediaDetails.getByRole("link", {
    name: "Media browser gallery",
  });
  await expect(galleryReference).toHaveAttribute(
    "href",
    `/admin/pages/${gallery.id}`,
  );
  await expect(
    mediaDetails.getByRole("button", { name: "Delete asset" }),
  ).toBeDisabled();
  await expect(mediaDetails).toContainText("cover image");
  await expect(mediaDetails).toContainText("gallery image");
}

test("@critical saves ordered Gallery images and a cover, previews unsaved changes and protects referenced assets", async ({
  page,
  request,
}) => {
  await signIn(page);
  const assets = await uploadGalleryFixtures(page);
  const { first, second } = await findGalleryFixtures(page, assets);
  const pickerFolderName = "Gallery picker folder";
  await moveSecondFixtureToFolder(page, second, pickerFolderName);
  const gallery = await openNewGalleryPage(page);

  const group = await chooseAndOrderGalleryImages(
    page,
    assets,
    pickerFolderName,
  );
  await chooseGalleryCover(page, assets[0]);
  const preview = await expectUnsavedPreview(page, request, first.id);
  await expectSavedGalleryPublished(page, request, preview, first.id);
  await page.reload();
  await expect(group.getByRole("listitem").first()).toContainText(assets[1]);
  await expectGalleryOnEveryTemplate(page, gallery.slug);
  await expectGalleryReferences(page, assets[0], gallery);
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
  await cover.getByRole("button", { name: "Choose from library" }).click();
  await picker.getByRole("button", { name: "post-original.png" }).click();
  await picker.getByRole("button", { name: "Use selection" }).click();
  await save.click();
  await expect(page.getByText("Post updated.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(cover.getByRole("img", { name: "Red rectangle" })).toBeVisible();
  const coverImage = cover.getByRole("img", { name: "Red rectangle" });
  const coverBounds = await coverImage.boundingBox();
  expect(coverBounds?.width).toBeLessThanOrEqual(240);
  await cover.getByRole("button", { name: /^View image / }).click();
  await expect(
    page.getByRole("dialog", { name: "Image viewer" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close image viewer" }).click();

  await cover.getByRole("button", { name: "Choose from library" }).click();
  await picker.getByRole("button", { name: "post-replacement.png" }).click();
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
  await cover
    .getByRole("button", { name: "Remove cover image reference" })
    .click();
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
