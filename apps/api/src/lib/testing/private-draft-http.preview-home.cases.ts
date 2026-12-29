import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { EMPTY_RICH_CONTENT } from "@nextpress/shared/content";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { randomUUID } from "node:crypto";
import { expect } from "vitest";

import {
  adminOrigin,
  webOrigin,
  browserExpect,
  authorId,
  db,
  startApp,
  browserForRehearsal,
  http,
  load,
  command,
  signIn,
  withUserRole,
  configureBrowserPage,
  observePreviewSnapshots,
  captureBrowserErrors,
  browserDiagnostics,
  recoveryOffer,
  restoreRecoveredDraft,
} from "./private-draft-rehearsal-fixtures";

import type {
  BrowserContext,
  Page,
  Response as PlaywrightResponse,
} from "@playwright/test";

import type { ContentActor } from "@/lib/auth/content-access";

type BrowserErrors = ReturnType<typeof captureBrowserErrors>;

type CoverPreviewState = {
  homepageId: string;
  homepageChanged: boolean;
  storyId?: string;
};

type HomepageComposition = typeof DEFAULT_HOMEPAGE_SETTINGS;

const storyTitle = "Cover preview story";

/**
 * The Homepage's Live Preview shows its composition, not a body. A published story with an
 * authorized cover thumbnail is selected as a featured story through the private draft and previewed in
 * the Homepage editor. The earlier scenario, an image block in a HOME page body, no longer exists:
 * the Homepage has no body, and its template renders stories and base content from the composition.
 */
export async function renderHomePreview() {
  await startApp("admin", 49311);
  await startApp("web", 49310);
  const { ensureSystemHomepage } =
    await import("@/lib/services/system-homepage");
  const homepageId = await ensureSystemHomepage();

  // An editor may edit the Homepage without owning it, so the rehearsal author works under the editor role
  // and the Homepage keeps its owner: changing the owner would leave its working draft inconsistent.
  await withUserRole("b04-editor", () => renderCoverPreviewOf(homepageId));
}

async function renderCoverPreviewOf(homepageId: string) {
  const browser = await browserForRehearsal();
  const context = await browser.newContext();
  const previewActor = { id: authorId, role: "AUTHOR" as const };
  const state: CoverPreviewState = { homepageId, homepageChanged: false };
  let testFailure: unknown;

  try {
    await runCoverPreview(context, previewActor, state);
  } catch (error) {
    testFailure = error;
  }

  await finishCoverPreview(context, state, testFailure);
}

async function runCoverPreview(
  context: BrowserContext,
  actor: ContentActor,
  state: CoverPreviewState,
) {
  const { media, source } = await storeCoverMedia(actor);
  const storedMedia = await requireStorageKey(media.id);
  await expectAnonymousMediaHidden(media.id);

  // The cover belongs to a draft story, so it stays protected and is not served publicly.
  const story = await createStory(media.id);
  state.storyId = story.id;
  await expectAnonymousMediaHidden(media.id);
  await expectProtectedMedia(media.id, source, storedMedia.key);

  // The story becomes public through its own publish action, as an author publishes it.
  const published = await setStoryStatus(
    story.id,
    story.workingVersion,
    "PUBLISHED",
  );
  await expectPublishedMedia(media.id);

  const page = await context.newPage();
  configureBrowserPage(page);
  await observePreviewSnapshots(page);
  const errors = captureBrowserErrors(page);
  await signIn(page);
  await expectCanonicalMedia(media.id);

  // Minimal shows one featured story with its cover, so the featured section carries the thumbnail.
  await saveHomepageComposition(state.homepageId, {
    ...DEFAULT_HOMEPAGE_SETTINGS,
    featured: {
      ...DEFAULT_HOMEPAGE_SETTINGS.featured,
      enabled: true,
      postIds: [story.id],
    },
  });
  state.homepageChanged = true;

  // The editor's draft preview resolves the featured story with its cover, through the same endpoint.
  const resolved = await http("/api/admin/homepage/preview", "POST", {
    template: "minimal",
    composition: {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      featured: {
        ...DEFAULT_HOMEPAGE_SETTINGS.featured,
        enabled: true,
        postIds: [story.id],
      },
    },
  });

  const resolvedBody = await resolved.text();
  expect(resolved.status, resolvedBody).toBe(200);
  expect(resolvedBody).toContain(`/media/${media.id}`);
  expect(resolvedBody).toMatch(/"width":640/);

  const preview = await openCoverPreview(page, media.id);
  await expectCoverThumbnail(page, errors, preview);
  await browserExpect(
    preview.frame.getByText(storyTitle).first(),
  ).toBeVisible();

  // Live Preview never publishes: the stored Homepage composition still has no featured section.
  const stored = await db.page.findUniqueOrThrow({
    where: { id: state.homepageId },
    select: { homepageComposition: true },
  });
  expect(
    (stored.homepageComposition as Partial<HomepageComposition> | null)
      ?.featured?.enabled ?? false,
  ).toBe(false);

  // Withdrawing the story makes its cover unavailable publicly again, and the owner keeps it.
  await setStoryStatus(story.id, published.workingVersion, "DRAFT");
  expect((await fetch(`${webOrigin}/media/${media.id}`)).status).toBe(404);
  expect(
    (await fetch(`${webOrigin}/media/${media.id}/variants/thumbnail`)).status,
  ).toBe(404);
  await expectOwnerMedia(media.id);

  // The Homepage draft no longer shows the story, and the unpublished story keeps no cover, so the media is removed.
  // The story row itself stays: deleting a page the Homepage draft history references would advance the Homepage source.
  await saveHomepageComposition(state.homepageId, DEFAULT_HOMEPAGE_SETTINGS);
  state.homepageChanged = false;
  await db.page.update({ where: { id: story.id }, data: { coverId: null } });
  state.storyId = undefined;
  await expectMediaDeleted(media.id, storedMedia.key);
}

async function expectMediaDeleted(mediaId: string, storageKey: string) {
  const { mediaStorage } = await import("../services/media-storage.server");
  const deletion = await http(`/api/media/${mediaId}`, "DELETE");
  const deletionBody = await deletion.text();
  expect(deletion.status, deletionBody).toBe(200);
  expect(await db.media.findUnique({ where: { id: mediaId } })).toBe(null);
  await expect(mediaStorage.read(storageKey)).rejects.toMatchObject({
    code: "ENOENT",
  });
}

async function finishCoverPreview(
  context: BrowserContext,
  state: CoverPreviewState,
  testFailure: unknown,
) {
  const cleanupFailures: unknown[] = [];

  try {
    await context.close();
  } catch (error) {
    cleanupFailures.push(error);
  }

  if (state.homepageChanged) {
    try {
      await saveHomepageComposition(
        state.homepageId,
        DEFAULT_HOMEPAGE_SETTINGS,
      );
    } catch (error) {
      cleanupFailures.push(error);
    }
  }

  if (state.storyId) {
    try {
      await db.page.delete({ where: { id: state.storyId } });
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

async function storeCoverMedia(actor: ContentActor) {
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

/**
 * The story row is created by the owner, as the other rehearsal records are: the rehearsal API role
 * cannot insert pages. Its publication below still goes through the post API.
 */
async function createStory(mediaId: string) {
  return db.page.create({
    data: {
      type: "POST",
      status: "DRAFT",
      slug: `cover-story-${randomUUID()}`,
      title: storyTitle,
      content: EMPTY_RICH_CONTENT,
      excerpt: EMPTY_RICH_CONTENT,
      authorId,
      coverId: mediaId,
    },
  });
}

async function setStoryStatus(
  storyId: string,
  expectedVersion: number,
  status: "PUBLISHED" | "DRAFT",
) {
  const response = await http(`/api/post/${storyId}`, "PUT", {
    status,
    expectedVersion,
  });
  expect(response.status).toBe(200);

  return ContentRecordSchema.parse(await response.json());
}

/** The Homepage's unsaved composition is saved through the private draft, never published. */
async function saveHomepageComposition(
  homepageId: string,
  composition: HomepageComposition,
) {
  const draft = await load(homepageId);

  const response = await http(
    `/api/private-drafts/${homepageId}`,
    "PUT",
    command(draft, { homepageComposition: composition }),
  );

  expect(response.status).toBe(200);
}

async function openCoverPreview(page: Page, mediaId: string) {
  await page.goto(`${adminOrigin}/admin/homepage`);
  const offer = recoveryOffer(page);
  const livePreview = page.getByRole("button", {
    name: "Live Preview",
    exact: true,
  });

  // A saved private draft opens with a recovery offer; wait for the offer or the ready editor first.
  await offer.or(livePreview).first().waitFor();

  if (await offer.isVisible()) {
    await restoreRecoveredDraft(page);
    // The editor is usable again only after the offer closes; Live Preview is clicked after that.
    await browserExpect(offer).toBeHidden();
  }

  const thumbnailResponse: Promise<PlaywrightResponse> = page.waitForResponse(
    (response) =>
      // The cover loads its derivative once generated, or the original before that, from the public origin.
      new RegExp(
        `/media/${mediaId}(/variants/(thumbnail|small|medium|large|xl))?(\\?|$)`,
      ).test(response.url()),
  );
  // A click failure must report itself; the thumbnail wait is consumed later, so it is marked handled here.
  thumbnailResponse.catch(() => undefined);
  await livePreview.click();

  const frame = page.frameLocator('iframe[title="Public frontend preview"]');
  await browserExpect(frame.locator("html")).toHaveAttribute(
    "data-preview-layout",
    "HOME",
  );
  await browserExpect(frame.locator("[data-home]")).toBeVisible();
  // The cover is drawn when its card scrolls into view. Until the draft homepage snapshot is applied the
  // frame shows the published homepage, whose cover request the bridge refuses because the draft has not
  // yet authorized it, and the later relayout moves the card. So the card is scrolled only once the draft
  // featured section is on screen, and the request is then made for media the bridge allows.
  const featured = frame.getByRole("region", {
    name: "Featured post",
    exact: true,
  });
  await browserExpect(featured).toBeVisible();
  await featured.scrollIntoViewIfNeeded();

  return { frame, thumbnailResponse };
}

async function expectCoverThumbnail(
  page: Page,
  errors: BrowserErrors,
  preview: { thumbnailResponse: Promise<PlaywrightResponse> },
) {
  const thumbnail = await preview.thumbnailResponse.catch(
    async (error: Error) => {
      throw new Error(
        `${error.message}\n${await browserDiagnostics(page, errors)}`,
      );
    },
  );
  expect(thumbnail.status()).toBe(200);
  expect(thumbnail.headers()["content-type"]).toMatch(/^image\//);
  expect(thumbnail.headers()["cache-control"]).toContain("no-store");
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
