import { randomUUID } from "node:crypto";
import { expect } from "vitest";

import {
  adminOrigin,
  webOrigin,
  browserExpect,
  authorId,
  db,
  startApp,
  rehearsalAppDiagnostics,
  browserForRehearsal,
  http,
  seed,
  signIn,
  configureBrowserPage,
  observePreviewSnapshots,
  captureBrowserErrors,
  browserDiagnostics,
} from "./private-draft-rehearsal-fixtures";

import type {
  BrowserContext,
  FrameLocator,
  Locator,
  Page,
  Response as PlaywrightResponse,
} from "@playwright/test";

import type { ContentActor } from "@/lib/auth/content-access";

type BrowserErrors = ReturnType<typeof captureBrowserErrors>;

type HomePreviewState = {
  draftId?: string;
  mediaId?: string;
  mediaDeleted: boolean;
};

type HomePreview = {
  frame: FrameLocator;
  previewImage: Locator;
  thumbnailResponse: Promise<PlaywrightResponse>;
};

/** The HOME preview renders its authorized thumbnail, and the public site stays hidden until publication. */
export async function renderHomePreview() {
  await startApp("admin", 49311);
  await startApp("web", 49310);
  const browser = await browserForRehearsal();
  const context = await browser.newContext();
  const previewActor = { id: authorId, role: "AUTHOR" as const };
  const state: HomePreviewState = { mediaDeleted: false };
  let testFailure: unknown;

  try {
    await runHomePreview(context, previewActor, state);
  } catch (error) {
    testFailure = error;
  }

  await finishHomePreview(context, previewActor, state, testFailure);
}

async function runHomePreview(
  context: BrowserContext,
  actor: ContentActor,
  state: HomePreviewState,
) {
  const { media, source } = await storeHomePreviewMedia(actor);
  state.mediaId = media.id;
  const storedMedia = await requireStorageKey(media.id);
  await expectAnonymousMediaHidden(media.id);

  const page = await context.newPage();
  configureBrowserPage(page);
  await observePreviewSnapshots(page);
  const errors = captureBrowserErrors(page);
  await signIn(page);
  await expectCanonicalMedia(media.id);

  const draft = await createHomePreviewDraft(media.id);
  state.draftId = draft.id;
  const preview = await openHomePreview(page, draft.id, media.id);
  await expectHomeThumbnail(page, errors, preview);
  await expectHomeEditorialContent(preview.frame, draft.slug);

  await verifyPublicMediaLifecycle(media.id, source, storedMedia.key);
  await db.page.delete({ where: { id: draft.id } });
  state.draftId = undefined;
  await expectMediaDeleted(state, media.id, storedMedia.key);
}

async function finishHomePreview(
  context: BrowserContext,
  actor: ContentActor,
  state: HomePreviewState,
  testFailure: unknown,
) {
  const cleanupFailures: unknown[] = [];

  try {
    await context.close();
  } catch (error) {
    cleanupFailures.push(error);
  }

  if (state.draftId) {
    try {
      await db.page.delete({ where: { id: state.draftId } });
    } catch (error) {
      cleanupFailures.push(error);
    }
  }

  if (state.mediaId && !state.mediaDeleted) {
    try {
      const { deleteMedia } = await import("../services/media.server");
      await deleteMedia(state.mediaId, actor);
      await db.mediaVariantAttemptFile.deleteMany({
        where: { mediaId: state.mediaId },
      });
    } catch (error) {
      cleanupFailures.push(error);
    }
  }

  if (testFailure !== undefined) {
    cleanupFailures.unshift(testFailure);
  }

  if (cleanupFailures.length === 1) {
    throw cleanupFailures[0];
  }

  if (cleanupFailures.length > 1) {
    throw new AggregateError(
      cleanupFailures,
      "Private preview test or cleanup failed",
    );
  }
}

async function storeHomePreviewMedia(actor: ContentActor) {
  const sharp = (await import("sharp")).default;
  const { storeMedia } = await import("../services/media.server");

  const source = await sharp({
    create: {
      width: 640,
      height: 360,
      channels: 3,
      background: "royalblue",
    },
  })
    .png()
    .toBuffer();

  const media = await storeMedia(
    { bytes: source, extension: "png", mime: "image/png" },
    actor,
    { filename: "preview.png", width: 640, height: 360 },
  );

  return { media, source };
}

async function requireStorageKey(mediaId: string) {
  const stored = await db.media.findUniqueOrThrow({
    where: { id: mediaId },
    select: { key: true },
  });

  if (!stored.key) {
    throw new Error("Stored rehearsal media has no storage key");
  }

  return { key: stored.key };
}

async function expectAnonymousMediaHidden(mediaId: string) {
  expect(
    (
      await http(
        `/api/media/${mediaId}/variants/thumbnail`,
        "GET",
        undefined,
        "",
      )
    ).status,
  ).toBe(404);
  expect(
    (await http(`/api/media/${mediaId}`, "GET", undefined, "")).status,
  ).toBe(404);
}

async function expectCanonicalMedia(mediaId: string) {
  const canonical = await http(`/api/media/${mediaId}`);
  expect(canonical.status).toBe(200);
  expect(canonical.headers.get("Content-Type")).toBe("image/png");
  expect(canonical.headers.get("Cache-Control")).toContain("no-store");
}

function createHomePreviewDraft(mediaId: string) {
  return db.page.create({
    data: {
      type: "PAGE",
      title: "Private preview source",
      slug: `private-preview-${randomUUID()}`,
      content: "Preview editorial introduction",
      authorId,
      status: "DRAFT",
      layout: "HOME",
      pageDocument: JSON.stringify({
        version: 1,
        blocks: [
          {
            id: "preview-thumbnail",
            version: 1,
            type: "image",
            props: { mediaId, alt: "Preview thumbnail" },
          },
        ],
      }),
    },
  });
}

async function openHomePreview(
  page: Page,
  draftId: string,
  mediaId: string,
): Promise<HomePreview> {
  await page.goto(`${adminOrigin}/admin/pages/${draftId}`);
  const recover = page.getByRole("button", {
    name: "Recover private draft",
  });

  if (await recover.isVisible()) {
    await recover.click();
  }

  const thumbnailResponse = page.waitForResponse((response) =>
    response.url().includes(`/api/media/${mediaId}/variants/thumbnail`),
  );
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  await browserExpect(
    page.getByLabel("Page type", { exact: true }),
  ).toHaveValue("HOME");

  const frame = page.frameLocator('iframe[title="Public frontend preview"]');
  await browserExpect(frame.locator("html")).toHaveAttribute(
    "data-preview-layout",
    "HOME",
  );
  await browserExpect(frame.locator("[data-home]")).toBeVisible();
  const previewImage = frame.getByRole("img", {
    name: "Preview thumbnail",
  });
  await previewImage.scrollIntoViewIfNeeded();

  return { frame, previewImage, thumbnailResponse };
}

async function expectHomeThumbnail(
  page: Page,
  errors: BrowserErrors,
  preview: HomePreview,
) {
  const thumbnail = await preview.thumbnailResponse.catch(
    async (error: Error) => {
      throw new Error(
        `${error.message}\n${await browserDiagnostics(page, errors)}`,
      );
    },
  );
  expect(thumbnail.status()).toBe(200);
  expect(thumbnail.headers()["content-type"]).toContain("image/webp");
  expect(thumbnail.headers()["cache-control"]).toContain("no-store");
  await browserExpect(preview.previewImage).toBeVisible();
  // The canvas preserves the 1200:800 layout box after its 1024px cap;
  // the 16:9 source is letterboxed inside that reserved space.
  await browserExpect(preview.previewImage).toHaveJSProperty("width", 1024);
  await browserExpect(preview.previewImage).toHaveJSProperty("height", 683);
  const renderedGeometry = await preview.previewImage.evaluate((canvas) => {
    const { width, height } = canvas.getBoundingClientRect();

    return { aspectRatio: width / height };
  });
  expect(renderedGeometry.aspectRatio).toBeCloseTo(1.5, 2);
}

async function expectHomeEditorialContent(
  frame: FrameLocator,
  draftSlug: string,
) {
  await browserExpect(
    frame.getByText("Preview editorial introduction"),
  ).toBeVisible();
  expect(
    (await http(`/api/public/pages/${draftSlug}`, "GET", undefined, "")).status,
  ).toBe(404);
}

async function expectMediaDeleted(
  state: HomePreviewState,
  mediaId: string,
  storageKey: string,
) {
  const { mediaStorage } = await import("../services/media-storage.server");
  const deletion = await http(`/api/media/${mediaId}`, "DELETE");
  const deletionBody = await deletion.text();
  expect(
    deletion.status,
    `${deletionBody}\n${rehearsalAppDiagnostics("api", 49312)}`,
  ).toBe(200);
  state.mediaDeleted = true;
  expect(await db.media.findUnique({ where: { id: mediaId } })).toBe(null);
  await expect(mediaStorage.read(storageKey)).rejects.toMatchObject({
    code: "ENOENT",
  });
}

/** Published media is served; once the page is unpublished the same URLs stop resolving publicly. */
async function verifyPublicMediaLifecycle(
  mediaId: string,
  source: Buffer,
  storageKey: string,
) {
  const page = await seed("POST");

  try {
    await db.page.update({
      where: { id: page.id },
      data: {
        content: JSON.stringify([
          {
            type: "image",
            mediaId,
            alt: "Published media",
            children: [{ text: "" }],
          },
        ]),
      },
    });

    await expectProtectedMedia(mediaId, source, storageKey);
    await expectPublishedMedia(mediaId);

    await db.page.update({
      where: { id: page.id },
      data: { status: "DRAFT" },
    });
    expect((await fetch(`${webOrigin}/media/${mediaId}`)).status).toBe(404);
    expect(
      (await fetch(`${webOrigin}/media/${mediaId}/variants/thumbnail`)).status,
    ).toBe(404);

    await expectOwnerMedia(mediaId);
  } finally {
    await db.page.delete({ where: { id: page.id } });
  }
}

async function expectProtectedMedia(
  mediaId: string,
  source: Buffer,
  storageKey: string,
) {
  const { mediaStorage } = await import("../services/media-storage.server");
  const protectedDeletion = await http(`/api/media/${mediaId}`, "DELETE");
  expect(protectedDeletion.status).toBe(409);
  expect(await db.media.findUnique({ where: { id: mediaId } })).not.toBe(null);
  await expect(mediaStorage.read(storageKey)).resolves.toEqual(source);
}

async function expectPublishedMedia(mediaId: string) {
  const publicOriginal = await fetch(`${webOrigin}/media/${mediaId}`);
  expect(publicOriginal.status).toBe(200);
  expect(publicOriginal.headers.get("content-type")).toBe("image/png");
  expect(publicOriginal.headers.get("cache-control")).toBe("no-store");
  expect(publicOriginal.headers.get("x-content-type-options")).toBe("nosniff");

  const publicThumbnail = await fetch(
    `${webOrigin}/media/${mediaId}/variants/thumbnail`,
  );
  expect(publicThumbnail.status).toBe(200);
  expect(publicThumbnail.headers.get("content-type")).toBe("image/webp");
  expect(publicThumbnail.headers.get("cache-control")).toBe("no-store");
}

async function expectOwnerMedia(mediaId: string) {
  const ownerOriginal = await http(`/api/media/${mediaId}`);
  expect(ownerOriginal.status).toBe(200);
  expect(ownerOriginal.headers.get("Cache-Control")).toContain("no-store");
  const ownerThumbnail = await http(`/api/media/${mediaId}/variants/thumbnail`);
  expect(ownerThumbnail.status).toBe(200);
  expect(ownerThumbnail.headers.get("Cache-Control")).toContain("no-store");
}
