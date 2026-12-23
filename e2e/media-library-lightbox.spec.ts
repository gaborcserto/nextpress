import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { serializeRichContent } from "@nextpress/shared/content";
import { MediaAssetSchema, type MediaAsset } from "@nextpress/shared/media";
import {
  expect,
  test,
  type APIRequestContext,
  type FrameLocator,
  type Locator,
  type Page,
  type Request as PageRequest,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import sharp from "sharp";

import {
  bounds,
  expectCenteredIcon,
  headers,
  png,
  signIn,
  web,
} from "./media-library.support";

test.setTimeout(120_000);

const screenshotDirectory = ".notes/admin-redesign/media-02d-visual";

type LightboxFixture = {
  name: string;
  format: "png" | "jpeg";
  width: number;
  height: number;
};

/** Shared state of one lightbox run: the uploaded images, the private asset and the gallery. */
type LightboxContext = {
  project: string;
  fixtures: readonly LightboxFixture[];
  assets: MediaAsset[];
  privateAsset: MediaAsset;
  gallery: { id: string; slug: string };
  group: Locator;
};

type ViewerParts = {
  view: Locator;
  adminViewer: Locator;
  portraitImage: Locator;
  filename: Locator;
  dimensions: Locator;
};

/** Uploads three images with distinct sizes; the tiny one has no derivative. */
async function uploadLightboxAssets(page: Page, project: string) {
  const fixtures: readonly LightboxFixture[] = [
    {
      name: `lightbox-${project}-landscape.png`,
      format: "png",
      width: 960,
      height: 540,
    },
    {
      name: `lightbox-${project}-portrait.jpg`,
      format: "jpeg",
      width: 360,
      height: 720,
    },
    {
      name: `lightbox-${project}-tiny.png`,
      format: "png",
      width: 120,
      height: 90,
    },
  ];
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

  return { fixtures, assets };
}

/** An unreferenced image must stay private: the public route answers 404 before any use. */
async function uploadPrivateAsset(page: Page, request: APIRequestContext) {
  const privateUpload = await page.request.post("/api/media", {
    headers,
    data: {
      data: png.toString("base64"),
      mime: "image/png",
      alt: "Unreferenced private image",
    },
  });
  expect(privateUpload.status()).toBe(201);
  const privateAsset = MediaAssetSchema.parse(await privateUpload.json());
  expect((await request.get(`${web}/media/${privateAsset.id}`)).status()).toBe(
    404,
  );

  return privateAsset;
}

/** Publishes a gallery of the three fixtures and saves it from the admin editor. */
async function publishLightboxGallery(
  page: Page,
  project: string,
  fixtures: readonly LightboxFixture[],
) {
  const created = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      layout: "GALLERY",
      status: "PUBLISHED",
      title: "Lightbox gallery",
      slug: `lightbox-gallery-${project}`,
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

  return { gallery, group };
}

/** Opens the middle image in the admin viewer and checks its content, focus and derivative source. */
async function expectAdminViewerContent(
  page: Page,
  { fixtures, assets, group }: LightboxContext,
): Promise<ViewerParts> {
  const view = group.getByRole("button", {
    name: `View image ${fixtures[1].name}`,
  });
  await view.click();
  const adminViewer = page.getByRole("dialog", { name: "Image viewer" });
  const portraitImage = adminViewer.getByRole("img", {
    name: "Lightbox subject 2",
  });
  const filename = adminViewer.getByText(fixtures[1].name);
  const dimensions = adminViewer.getByText(/\d+ . \d+ px/);
  await expect(adminViewer.getByText("Image 2 of 3")).toBeVisible();
  await expect(
    adminViewer.getByRole("button", { name: "Close image viewer" }),
  ).toBeFocused();
  await expect(portraitImage).toHaveJSProperty("complete", true);
  await expect(adminViewer.getByText("360 × 720 px")).toBeVisible();
  expect(
    await portraitImage.evaluate(
      (image: HTMLImageElement) => new URL(image.currentSrc).pathname,
    ),
  ).toMatch(new RegExp(`^/api/media/${assets[1].id}(/variants/\\w+)?$`));
  await expect(filename).toBeVisible();
  await expect(dimensions).toBeVisible();

  return { view, adminViewer, portraitImage, filename, dimensions };
}

/** The filename and dimensions sit under the image, and the thumbnails start below them. */
async function expectAdminViewerLayout(
  page: Page,
  { adminViewer, portraitImage, filename, dimensions }: ViewerParts,
) {
  const [imageBounds, filenameBounds, dimensionsBounds] = await Promise.all([
    portraitImage.boundingBox(),
    filename.boundingBox(),
    dimensions.boundingBox(),
  ]);
  expect(filenameBounds?.y).toBeGreaterThan(
    (imageBounds?.y ?? 0) + (imageBounds?.height ?? 0),
  );
  expect(
    (filenameBounds?.y ?? 0) -
      ((imageBounds?.y ?? 0) + (imageBounds?.height ?? 0)),
  ).toBeLessThan(32);
  expect(dimensionsBounds?.y).toBeGreaterThanOrEqual(
    (filenameBounds?.y ?? 0) + (filenameBounds?.height ?? 0),
  );
  const thumbnailsBounds = await bounds(
    adminViewer.getByRole("navigation", { name: "Thumbnails" }),
  );
  expect(
    (dimensionsBounds?.y ?? 0) + (dimensionsBounds?.height ?? 0),
  ).toBeLessThanOrEqual(thumbnailsBounds.y + 1);
  const lightboxStyles = await adminViewer.evaluate((dialog) => ({
    surface: getComputedStyle(dialog).backgroundColor,
    backdrop: getComputedStyle(dialog, "::backdrop").backgroundColor,
    blur: getComputedStyle(dialog, "::backdrop").backdropFilter,
  }));
  expect(lightboxStyles.surface).toBe("rgba(0, 0, 0, 0)");
  expect(lightboxStyles.backdrop).toBe("rgba(0, 0, 0, 0.8)");
  expect(lightboxStyles.blur).toBe("blur(4px)");
  const closeStyles = await adminViewer
    .getByRole("button", { name: "Close image viewer" })
    .evaluate((button) => ({
      background: getComputedStyle(button).backgroundColor,
      color: getComputedStyle(button).color,
    }));
  expect(closeStyles.background).toBe("rgba(17, 24, 39, 0.78)");
  expect(closeStyles.color).toBe("oklch(1 0 0)");
  mkdirSync(screenshotDirectory, { recursive: true });
  await page.screenshot({
    path: `${screenshotDirectory}/admin-lightbox-${test.info().project.name}-light.png`,
    animations: "disabled",
  });
}

/** Arrow keys move to the next image, and Escape returns focus to the opener. */
async function expectAdminViewerNavigation(
  page: Page,
  { view, adminViewer }: ViewerParts,
) {
  await page.keyboard.press("ArrowRight");
  await expect(adminViewer.getByText("Image 3 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(adminViewer).toBeHidden();
  await expect(view).toBeFocused();
}

/** The dark theme keeps the viewer legible; forced colors and reduced motion still close it. */
async function expectDarkAndAccessibleViewer(
  page: Page,
  { fixtures, group, project }: LightboxContext,
) {
  await page.getByRole("button", { name: "Theme: Light" }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.getByRole("button", { name: "Theme: Dark" })).toBeVisible();
  const darkView = group.getByRole("button", {
    name: `View image ${fixtures[1].name}`,
  });
  await darkView.click();
  const darkAdminViewer = page.getByRole("dialog", { name: "Image viewer" });
  await expect(darkAdminViewer.getByText("360 × 720 px")).toBeVisible();
  await expect(
    darkAdminViewer.getByRole("img", { name: "Lightbox subject 2" }),
  ).toHaveJSProperty("complete", true);
  await page.screenshot({
    path: `${screenshotDirectory}/admin-lightbox-${project}-dark.png`,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(darkAdminViewer).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press("Escape");
  await expect(darkAdminViewer).toBeHidden();
  await expect(darkView).toBeFocused();
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await darkView.click();
  const accessibleAdminViewer = page.getByRole("dialog", {
    name: "Image viewer",
  });
  await expect(accessibleAdminViewer).toBeVisible();
  await expect(accessibleAdminViewer).toHaveCSS("animation-name", "none");
  await expect(
    accessibleAdminViewer.getByRole("button", { name: "Close image viewer" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(accessibleAdminViewer).toBeHidden();
  await expect(darkView).toBeFocused();
  await page.emulateMedia({
    forcedColors: "none",
    reducedMotion: "no-preference",
  });
}

/** The preview toolbar icons are centred and keep the same size; the viewport selector narrows the frame. */
async function expectPreviewChrome(page: Page) {
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  const previewOpener = preview.getByRole("button", {
    name: "Open image 1 in the viewer: Lightbox subject 1",
  });
  await expect(previewOpener).toBeVisible({ timeout: 15_000 });
  const previewTab = page.getByRole("button", {
    name: "Open preview in new tab",
  });
  const fullscreen = page.getByRole("button", { name: "Fullscreen preview" });

  const [tabBounds, fullscreenBounds] = await Promise.all([
    expectCenteredIcon(previewTab),
    expectCenteredIcon(fullscreen),
  ]);
  expect(tabBounds.width).toBe(fullscreenBounds.width);
  await previewTab.hover();
  await expect(
    page.getByRole("tooltip").filter({ hasText: "Open preview in new tab" }),
  ).toBeVisible();
  await fullscreen.focus();
  await expect(fullscreen).toBeFocused();
  const viewportSelector = page.getByRole("combobox", { name: "Viewport" });
  const previewFrame = page.locator('iframe[title="Public frontend preview"]');
  await viewportSelector.selectOption("375px");
  const mobileFrame = await bounds(previewFrame);
  expect(mobileFrame.width).toBeCloseTo(375, 1);
  await viewportSelector.selectOption("100%");
  await expect
    .poll(async () => (await bounds(previewFrame)).width)
    .toBeGreaterThan(mobileFrame.width);

  return { preview, previewOpener };
}

/** The preview asks the admin for an original and a variant, the way the public frame does. */
async function requestPreviewMedia(
  preview: FrameLocator,
  ctx: LightboxContext,
) {
  await preview.locator("body").evaluate((_body, id) => {
    window.parent.postMessage(
      {
        type: "nextpress:media-request",
        session: window.location.hash.slice(1),
        id,
        requestId: crypto.randomUUID(),
        original: true,
      },
      "http://localhost:49201",
    );
  }, ctx.privateAsset.id);
  await preview.locator("body").evaluate((_body, id) => {
    window.parent.postMessage(
      {
        type: "nextpress:media-request",
        session: window.location.hash.slice(1),
        id,
        requestId: crypto.randomUUID(),
        variant: "xl",
      },
      "http://localhost:49201",
    );
  }, ctx.assets[0].id);
}

/** The preview toolbar stays usable at desktop, tablet and phone widths. */
async function expectPreviewViewports(page: Page, project: string) {
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("combobox", { name: "Viewport" }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Viewport" })
      .scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `.notes/admin-redesign/media-02c-${project}-en-light-${width}.png`,
    });
  }
}

/** A failed original opens the viewer with a retry; once it recovers, the viewer navigates normally. */
async function expectPreviewViewerRecovery(
  page: Page,
  preview: FrameLocator,
  previewOpener: Locator,
  assets: MediaAsset[],
) {
  const unavailableOriginal = `**/api/media/${assets[0].id}`;
  await page.route(unavailableOriginal, (route) =>
    route.fulfill({ status: 404, body: "Unavailable" }),
  );
  await previewOpener.click();
  const previewViewer = preview.getByRole("dialog", { name: "Image viewer" });
  await expect(previewViewer.getByText("Image 1 of 3")).toBeVisible();
  const unavailable = previewViewer.getByRole("alert");
  await expect(unavailable).toBeVisible();
  await page.unroute(unavailableOriginal);
  await unavailable.getByRole("button").click();
  await expect
    .poll(() =>
      previewViewer
        .getByRole("img", { name: "Lightbox subject 1" })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await previewViewer.getByRole("button", { name: "Next image" }).click();
  await expect(previewViewer.getByText("Image 2 of 3")).toBeVisible();
  await page.mouse.move(5, 800);
  await page.mouse.wheel(0, 500);
  await previewViewer
    .getByRole("navigation", { name: "Thumbnails" })
    .getByRole("button", { name: "Image 3 of 3" })
    .click();
  await expect(previewViewer.getByText("Image 3 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(previewViewer).toBeHidden();
  await expect(previewOpener).toBeFocused();
}

/** The preview fetches only the public derivatives of the gallery, never the private asset. */
function expectPreviewRequests(
  previewRequests: string[],
  ctx: LightboxContext,
) {
  expect(
    previewRequests.some(
      (url) => new URL(url).pathname === `/api/media/${ctx.assets[0].id}`,
    ),
  ).toBe(true);
  expect(
    previewRequests.some(
      (url) =>
        new URL(url).pathname ===
        `/api/media/${ctx.assets[0].id}/variants/small`,
    ),
  ).toBe(true);
  expect(previewRequests.every((url) => new URL(url).origin !== web)).toBe(
    true,
  );
  expect(
    previewRequests.some((url) =>
      url.includes(`/media/${ctx.privateAsset.id}`),
    ),
  ).toBe(false);
  expect(
    previewRequests.some(
      (url) =>
        new URL(url).pathname === `/api/media/${ctx.assets[0].id}/variants/xl`,
    ),
  ).toBe(false);
}

/** The live preview runs the whole viewer flow, and the requests it makes are recorded and checked. */
async function expectLivePreviewViewer(page: Page, ctx: LightboxContext) {
  const previewRequests: string[] = [];

  const recordPreviewRequest = (request: PageRequest) => {
    if (
      [...ctx.assets, ctx.privateAsset].some(({ id }) =>
        request.url().includes(`/media/${id}`),
      )
    ) {
      previewRequests.push(request.url());
    }
  };
  page.on("request", recordPreviewRequest);
  const { preview, previewOpener } = await expectPreviewChrome(page);
  await requestPreviewMedia(preview, ctx);
  await expectPreviewViewports(page, ctx.project);
  await expectPreviewViewerRecovery(page, preview, previewOpener, ctx.assets);
  page.off("request", recordPreviewRequest);
  expectPreviewRequests(previewRequests, ctx);
}

/** The Hungarian admin keeps its viewer usable at every width and under forced colors. */
async function expectHungarianAdminPreview(page: Page, project: string) {
  await page.context().addCookies([
    { name: "theme", value: "dark", url: "http://localhost:49201" },
    { name: "admin-locale", value: "hu", url: "http://localhost:49201" },
  ]);
  await page.reload();
  await page.getByRole("button", { name: "Élő előnézet", exact: true }).click();
  await expect(
    page.frameLocator("iframe").getByRole("button", {
      name: "Open image 1 in the viewer: Lightbox subject 1",
    }),
  ).toBeVisible({ timeout: 15_000 });

  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("combobox", { name: "Nézetméret" }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Nézetméret" })
      .scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `.notes/admin-redesign/media-02c-${project}-hu-dark-${width}.png`,
    });
  }
}

/** Forced colors at 200% text size keep the viewport control focusable and inside the phone width. */
async function expectEnlargedTextControls(page: Page, project: string) {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const enlargedText = await page.addStyleTag({
    content: "html { font-size: 200% !important; }",
  });

  const viewportControl = page.getByRole("combobox", { name: "Nézetméret" });
  await viewportControl.focus();
  await expect(viewportControl).toBeFocused();
  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll("body *"))
      .filter(
        (element) =>
          element.getBoundingClientRect().right >
          document.documentElement.clientWidth + 1,
      )
      .map((element) => ({
        tag: element.tagName,
        className: element.getAttribute("class"),
        right: Math.round(element.getBoundingClientRect().right),
      }))
      .slice(0, 20),
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    JSON.stringify(overflow),
  ).toBeLessThanOrEqual(320);
  await viewportControl.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `.notes/admin-redesign/media-02c-${project}-forced-colors-200.png`,
  });
  await enlargedText.evaluate((style) => style.parentNode?.removeChild(style));
  await page.emulateMedia({
    forcedColors: "none",
    reducedMotion: "no-preference",
  });
}

/** A thumbnail-sized PNG has no derivative; the API answers with its canonical bytes, and the Web proxy forwards them. */
async function expectThumbnailFallback(
  request: APIRequestContext,
  assets: MediaAsset[],
) {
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
}

/** Opens the site navigation when it is closed, retrying until the toggle reflects the new state. */
async function openSiteNavigation(
  page: Page,
  openName: string,
  closeName: string,
) {
  await expect(async () => {
    if (await page.getByRole("button", { name: closeName }).isVisible()) {
      return;
    }

    await page.getByRole("button", { name: openName }).click({ timeout: 1000 });
    await expect(page.getByRole("button", { name: closeName })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole("button", { name: closeName }).click();
}

/** The English gallery opens the shared viewer on the derived sources, and the thumbnails navigate it. */
async function expectEnglishPublicGallery(page: Page, ctx: LightboxContext) {
  const { gallery, assets } = ctx;
  await page.goto(`${web}/en/pages/${gallery.slug}`);
  const opener = page.getByRole("link", { name: "Lightbox subject 1" });
  await openSiteNavigation(page, "Open navigation", "Close navigation");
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
}

/** The Hungarian gallery keeps its localized navigation and viewer. */
async function expectHungarianPublicGallery(page: Page, ctx: LightboxContext) {
  await page.goto(`${web}/hu/pages/${ctx.gallery.slug}`);
  await openSiteNavigation(page, "Menü megnyitása", "Menü bezárása");
  await page.getByRole("link", { name: "Lightbox subject 2" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Képnézegető" })
      .getByText("2. kép 3 közül"),
  ).toBeVisible();
}

/** A post whose image is the rich body or the structured page document, with its cover set to the thumbnail. */
async function createMediaPost(
  page: Page,
  kind: "rich" | "structured",
  { project, assets }: LightboxContext,
) {
  const slug = `media-${kind}-${project}`;
  const response = await page.request.post("/api/post", {
    headers,
    data: {
      type: "POST",
      status: "PUBLISHED",
      title: `Media ${kind}`,
      slug,
      coverId: assets[2].id,
      ...(kind === "rich"
        ? {
            content: serializeRichContent([
              {
                type: "image",
                mediaId: assets[0].id,
                alt: `Media ${kind}`,
                children: [{ text: "" }],
              },
            ]),
          }
        : {
            pageDocument: {
              version: 1,
              blocks: [
                {
                  id: "media-image",
                  version: 1,
                  type: "image",
                  props: { mediaId: assets[0].id, alt: `Media ${kind}` },
                },
              ],
            },
          }),
    },
  });
  expect(response.status()).toBe(201);
  await page.goto(`${web}/en/posts/${slug}`);
  const image = page.getByRole("img", { name: `Media ${kind}` });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("srcset", /variants\/small 320w/);
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(
    await image.evaluate(
      (element: HTMLImageElement) => new URL(element.currentSrc).pathname,
    ),
  ).toMatch(new RegExp(`^/media/${assets[0].id}/variants/(small|medium)$`));

  return image;
}

/** A failing derivative falls back to the original; the page stops requesting it and the size is unchanged. */
async function expectRichImageFallback(
  page: Page,
  image: Locator,
  assets: MediaAsset[],
) {
  const originalBounds = await image.boundingBox();
  const variantRequests: string[] = [];
  const variantRoute = `**/media/${assets[0].id}/variants/**`;
  const variantPath = new RegExp(
    `^/media/${assets[0].id}/variants/(small|medium)$`,
  );
  await page.route(variantRoute, async (route) => {
    variantRequests.push(new URL(route.request().url()).pathname);
    await route.fulfill({ status: 503, body: "Unavailable" });
  });
  await page.reload();
  await image.scrollIntoViewIfNeeded();
  await expect(image).toHaveAttribute("src", `/media/${assets[0].id}`);
  await expect(image).not.toHaveAttribute("srcset");
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBe(960);
  // Some browsers repeat an identical failed derivative request (WebKit does, Chromium and
  // Firefox do not), so the exact count is browser-specific. The contract checked here: the
  // failed attempts target this asset's derivatives, and the page reaches network idle, which
  // would not happen while the page kept retrying a failing derivative.
  await page.waitForLoadState("networkidle");
  expect(variantRequests.length).toBeGreaterThan(0);

  for (const pathname of variantRequests) {
    expect(pathname).toMatch(variantPath);
  }

  await expect(image).toHaveAttribute("src", `/media/${assets[0].id}`);
  await expect(image).not.toHaveAttribute("srcset");
  const fallbackBounds = await image.boundingBox();
  expect(fallbackBounds?.width).toBeCloseTo(originalBounds?.width ?? 0, 1);
  expect(fallbackBounds?.height).toBeCloseTo(originalBounds?.height ?? 0, 1);
  await page.unroute(variantRoute);
}

/** One template: the gallery opens the viewer, and the media posts render their derivatives without overflow. */
async function expectTemplateLightbox(
  page: Page,
  template: "minimal" | "magazine",
  ctx: LightboxContext,
) {
  const appearance = await page.request.put("/api/admin/settings/appearance", {
    headers,
    data: {
      websiteTemplate: template,
      templateSettings: DEFAULT_APPEARANCE.templateSettings,
      colorMode: "light",
    },
  });
  expect(appearance.status()).toBe(200);
  await page.goto(`${web}/en/pages/${ctx.gallery.slug}`);
  await expect(page.locator("html")).toHaveAttribute(
    "data-website-template",
    template,
  );
  const galleryImage = page.getByRole("link", { name: "Lightbox subject 1" });
  await expect(galleryImage).toBeVisible();
  await expect(galleryImage.locator("img")).toHaveAttribute(
    "srcset",
    /variants\/small 320w/,
  );
  await openSiteNavigation(page, "Open navigation", "Close navigation");
  await galleryImage.click();
  await expect(
    page.getByRole("dialog", { name: "Image viewer" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Image viewer" })).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.screenshot({
    path: `.notes/admin-redesign/media-02c-${ctx.project}-${template}-gallery.png`,
    animations: "disabled",
  });

  for (const kind of ["rich", "structured"] as const) {
    await page.goto(`${web}/en/posts/media-${kind}-${ctx.project}`);
    const contentImage = page.getByRole("img", { name: `Media ${kind}` });
    await expect(contentImage).toBeVisible();
    await expect(contentImage).toHaveAttribute(
      "srcset",
      /variants\/small 320w/,
    );
    await expect(
      page.locator(`a[href="/media/${ctx.assets[2].id}"]`).getByRole("img", {
        name: "Lightbox subject 3",
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.screenshot({
      path: `.notes/admin-redesign/media-02c-${ctx.project}-${template}-${kind}.png`,
      animations: "disabled",
    });
  }
}

/** Deleting the gallery releases its public image, but the admin-only asset remains until it is deleted. */
async function expectGalleryDeletion(
  page: Page,
  request: APIRequestContext,
  ctx: LightboxContext,
) {
  const { gallery, assets } = ctx;
  await page.goto(`${web}/en/pages/${gallery.slug}`);
  expect((await request.get(`${web}/media/${assets[1].id}`)).status()).toBe(
    200,
  );
  expect(
    (
      await page.request.delete(`/api/pages/${gallery.id}`, { headers })
    ).status(),
  ).toBe(200);
  expect(
    await page.evaluate(
      async (id) => (await fetch(`/media/${id}`, { cache: "no-store" })).status,
      assets[1].id,
    ),
  ).toBe(404);
  expect(
    (
      await request.get(`${web}/media/${assets[1].id}/variants/thumbnail`)
    ).status(),
  ).toBe(404);
  expect((await page.request.get(`/api/media/${assets[1].id}`)).status()).toBe(
    200,
  );
}

/** The private asset is deleted through the API, and both its admin and public routes then answer 404. */
async function expectPrivateAssetDeletion(
  page: Page,
  request: APIRequestContext,
  privateAsset: MediaAsset,
) {
  expect(
    (
      await page.request.delete(`/api/media/${privateAsset.id}`, { headers })
    ).status(),
  ).toBe(200);
  expect(
    (await page.request.get(`/api/media/${privateAsset.id}`)).status(),
  ).toBe(404);
  expect((await request.get(`${web}/media/${privateAsset.id}`)).status()).toBe(
    404,
  );
}

test("@cross-browser views gallery images in the shared lightbox in Admin and on the published page", async ({
  page,
  request,
}) => {
  await signIn(page);
  await page
    .context()
    .addCookies([
      { name: "theme", value: "light", url: "http://localhost:49201" },
    ]);
  const project = test.info().project.name;
  const { fixtures, assets } = await uploadLightboxAssets(page, project);
  const privateAsset = await uploadPrivateAsset(page, request);

  const { gallery, group } = await publishLightboxGallery(
    page,
    project,
    fixtures,
  );
  const ctx: LightboxContext = {
    project,
    fixtures,
    assets,
    privateAsset,
    gallery,
    group,
  };

  const viewer = await expectAdminViewerContent(page, ctx);
  await expectAdminViewerLayout(page, viewer);
  await expectAdminViewerNavigation(page, viewer);
  await expectDarkAndAccessibleViewer(page, ctx);
  await expectLivePreviewViewer(page, ctx);
  await expectHungarianAdminPreview(page, project);
  await expectEnlargedTextControls(page, project);
  await expectThumbnailFallback(request, assets);
  await expectEnglishPublicGallery(page, ctx);
  await expectHungarianPublicGallery(page, ctx);

  for (const kind of ["rich", "structured"] as const) {
    const image = await createMediaPost(page, kind, ctx);

    if (kind === "rich") {
      await expectRichImageFallback(page, image, assets);
    }
  }

  for (const template of ["minimal", "magazine"] as const) {
    await expectTemplateLightbox(page, template, ctx);
  }

  await expectGalleryDeletion(page, request, ctx);
  await expectPrivateAssetDeletion(page, request, privateAsset);
});
