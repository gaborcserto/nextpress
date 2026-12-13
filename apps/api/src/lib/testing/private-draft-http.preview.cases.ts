import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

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
  withTemporaryAppearance,
  withoutExistingHomepage,
  signIn,
  configureBrowserPage,
  observePreviewSnapshots,
  captureBrowserErrors,
  browserDiagnostics,
} from "./private-draft-rehearsal-fixtures";

async function verifyPublicMediaLifecycle(
  mediaId: string,
  source: Buffer,
  storageKey: string,
) {
  const { mediaStorage } = await import("../services/media-storage.server");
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

    const protectedDeletion = await http(`/api/media/${mediaId}`, "DELETE");
    expect(protectedDeletion.status).toBe(409);
    expect(await db.media.findUnique({ where: { id: mediaId } })).not.toBe(
      null,
    );
    await expect(mediaStorage.read(storageKey)).resolves.toEqual(source);

    const publicOriginal = await fetch(`${webOrigin}/media/${mediaId}`);
    expect(publicOriginal.status).toBe(200);
    expect(publicOriginal.headers.get("content-type")).toBe("image/png");
    expect(publicOriginal.headers.get("cache-control")).toBe("no-store");
    expect(publicOriginal.headers.get("x-content-type-options")).toBe(
      "nosniff",
    );

    const publicThumbnail = await fetch(
      `${webOrigin}/media/${mediaId}/variants/thumbnail`,
    );
    expect(publicThumbnail.status).toBe(200);
    expect(publicThumbnail.headers.get("content-type")).toBe("image/webp");
    expect(publicThumbnail.headers.get("cache-control")).toBe("no-store");

    await db.page.update({
      where: { id: page.id },
      data: { status: "DRAFT" },
    });
    expect((await fetch(`${webOrigin}/media/${mediaId}`)).status).toBe(404);
    expect(
      (await fetch(`${webOrigin}/media/${mediaId}/variants/thumbnail`)).status,
    ).toBe(404);

    const ownerOriginal = await http(`/api/media/${mediaId}`);
    expect(ownerOriginal.status).toBe(200);
    expect(ownerOriginal.headers.get("Cache-Control")).toContain("no-store");
    const ownerThumbnail = await http(
      `/api/media/${mediaId}/variants/thumbnail`,
    );
    expect(ownerThumbnail.status).toBe(200);
    expect(ownerThumbnail.headers.get("Cache-Control")).toContain("no-store");
  } finally {
    await db.page.delete({ where: { id: page.id } });
  }
}

export function registerPreview() {
  describe("Private draft browser previews", () => {
    it("renders private HOME preview content and its authorized thumbnail", async () => {
      await withoutExistingHomepage(async () => {
        await startApp("admin", 49311);
        await startApp("web", 49310);
        const browser = await browserForRehearsal();
        const context = await browser.newContext();
        const previewActor = { id: authorId, role: "AUTHOR" as const };
        let draftId: string | undefined;
        let mediaId: string | undefined;
        let mediaDeleted = false;
        let testFailure: unknown;

        try {
          const sharp = (await import("sharp")).default;
          const { storeMedia } = await import("../services/media.server");
          const { mediaStorage } =
            await import("../services/media-storage.server");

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
            source,
            "png",
            "image/png",
            previewActor,
            { filename: "preview.png", width: 640, height: 360 },
          );
          mediaId = media.id;
          const storedMedia = await db.media.findUniqueOrThrow({
            where: { id: media.id },
            select: { key: true },
          });

          if (!storedMedia.key) {
            throw new Error("Stored rehearsal media has no storage key");
          }

          expect(
            (
              await http(
                `/api/media/${media.id}/variants/thumbnail`,
                "GET",
                undefined,
                "",
              )
            ).status,
          ).toBe(404);
          expect(
            (await http(`/api/media/${media.id}`, "GET", undefined, "")).status,
          ).toBe(404);
          const page = await context.newPage();
          configureBrowserPage(page);
          await observePreviewSnapshots(page);
          const errors = captureBrowserErrors(page);
          await signIn(page);

          const canonical = await http(`/api/media/${media.id}`);
          expect(canonical.status).toBe(200);
          expect(canonical.headers.get("Content-Type")).toBe("image/png");
          expect(canonical.headers.get("Cache-Control")).toContain("no-store");

          const draft = await db.page.create({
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
                    props: { mediaId: media.id, alt: "Preview thumbnail" },
                  },
                ],
              }),
            },
          });
          draftId = draft.id;
          await page.goto(`${adminOrigin}/admin/pages/${draft.id}`);
          const recover = page.getByRole("button", {
            name: "Recover private draft",
          });

          if (await recover.isVisible()) {
            await recover.click();
          }

          const thumbnailResponse = page.waitForResponse((response) =>
            response
              .url()
              .includes(`/api/media/${media.id}/variants/thumbnail`),
          );
          await page
            .getByRole("button", { name: "Live Preview", exact: true })
            .click();
          await browserExpect(
            page.getByLabel("Page type", { exact: true }),
          ).toHaveValue("HOME");

          const frame = page.frameLocator(
            'iframe[title="Public frontend preview"]',
          );
          await browserExpect(frame.locator("html")).toHaveAttribute(
            "data-preview-layout",
            "HOME",
          );
          await browserExpect(frame.locator("[data-blog-home]")).toBeVisible();
          const previewImage = frame.getByRole("img", {
            name: "Preview thumbnail",
          });
          await previewImage.scrollIntoViewIfNeeded();

          const thumbnail = await thumbnailResponse.catch(
            async (error: Error) => {
              throw new Error(
                `${error.message}\n${await browserDiagnostics(page, errors)}`,
              );
            },
          );
          expect(thumbnail.status()).toBe(200);
          expect(thumbnail.headers()["content-type"]).toContain("image/webp");
          expect(thumbnail.headers()["cache-control"]).toContain("no-store");
          await browserExpect(previewImage).toBeVisible();
          // The canvas preserves the 1200:800 layout box after its 1024px cap;
          // the 16:9 source is letterboxed inside that reserved space.
          await browserExpect(previewImage).toHaveJSProperty("width", 1024);
          await browserExpect(previewImage).toHaveJSProperty("height", 683);
          const renderedGeometry = await previewImage.evaluate((canvas) => {
            const { width, height } = canvas.getBoundingClientRect();

            return { aspectRatio: width / height };
          });
          expect(renderedGeometry.aspectRatio).toBeCloseTo(1.5, 2);
          await browserExpect(
            frame.getByText("Preview editorial introduction"),
          ).toBeVisible();
          expect(
            (
              await http(
                `/api/public/pages/${draft.slug}`,
                "GET",
                undefined,
                "",
              )
            ).status,
          ).toBe(404);

          await verifyPublicMediaLifecycle(media.id, source, storedMedia.key);
          await db.page.delete({ where: { id: draft.id } });
          draftId = undefined;

          const deletion = await http(`/api/media/${media.id}`, "DELETE");
          const deletionBody = await deletion.text();
          expect(
            deletion.status,
            `${deletionBody}\n${rehearsalAppDiagnostics("api", 49312)}`,
          ).toBe(200);
          mediaDeleted = true;
          expect(await db.media.findUnique({ where: { id: media.id } })).toBe(
            null,
          );
          await expect(
            mediaStorage.read(storedMedia.key),
          ).rejects.toMatchObject({
            code: "ENOENT",
          });
        } catch (error) {
          testFailure = error;
        }

        const cleanupFailures: unknown[] = [];

        try {
          await context.close();
        } catch (error) {
          cleanupFailures.push(error);
        }

        if (draftId) {
          try {
            await db.page.delete({ where: { id: draftId } });
          } catch (error) {
            cleanupFailures.push(error);
          }
        }

        if (mediaId && !mediaDeleted) {
          try {
            const { deleteMedia } = await import("../services/media.server");
            await deleteMedia(mediaId, previewActor);
            await db.mediaVariantAttemptFile.deleteMany({ where: { mediaId } });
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
      });
    }, 60000);

    it.each(
      (["classic", "modern", "minimal"] as const).flatMap((preset) =>
        (["STANDARD", "HOME", "POSTS", "GALLERY"] as const).map((layout) => ({
          preset,
          layout,
        })),
      ),
    )(
      "renders $preset $layout private preview",
      async ({ preset, layout }) => {
        await startApp("admin", 49311);
        await startApp("web", 49310);
        const browser = await browserForRehearsal();
        const context = await browser.newContext();

        try {
          const page = await context.newPage();
          configureBrowserPage(page);
          await observePreviewSnapshots(page);
          const errors = captureBrowserErrors(page);
          await signIn(page);
          const previewSlug = `preview-draft-${randomUUID()}`;
          const previewPage = await db.page.create({
            data: {
              type: "PAGE",
              layout: "STANDARD",
              title: "Preview saved title",
              slug: previewSlug,
              content: "Preview editorial introduction",
              authorId,
              status: "DRAFT",
            },
          });

          if (layout === "POSTS") {
            await seed("POST");
          }

          const editorUrl = `${adminOrigin}/admin/pages/${previewPage.id}`;
          const frame = page.frameLocator(
            'iframe[title="Public frontend preview"]',
          );

          await withoutExistingHomepage(() =>
            withTemporaryAppearance(async () => {
              const settings = { stylePreset: preset, postsPerPage: 1 };
              await db.siteSettings.upsert({
                where: { id: "default" },
                create: settings,
                update: settings,
              });
              await page.setViewportSize(
                preset === "minimal"
                  ? { width: 390, height: 844 }
                  : { width: 1440, height: 900 },
              );
              await page.goto(editorUrl);
              const recover = page.getByRole("button", {
                name: "Recover private draft",
              });
              await browserExpect(
                page.getByRole("region", {
                  name: /Private draft|Recover private draft/i,
                }),
              ).toBeVisible();

              if (await recover.isVisible()) {
                await recover.click();
              }

              await page
                .getByRole("button", { name: "Live Preview", exact: true })
                .click();

              if (preset === "minimal") {
                await page.getByLabel("Preview language").selectOption("hu");
                await page
                  .getByRole("button", { name: "Show editing" })
                  .click();
              }

              const layoutField = page.getByLabel("Page type", { exact: true });
              const titleField = page.getByLabel("Title", { exact: true });

              await browserExpect(layoutField).toBeEnabled();
              await browserExpect(
                layoutField.locator(`option[value="${layout}"]`),
                `${preset} preview: ${layout} should be selectable`,
              ).toBeEnabled();
              await layoutField.selectOption(layout);
              await browserExpect(layoutField).toHaveValue(layout);
              const title = `${preset} ${layout} editorial preview`;
              await titleField.fill(title);

              if (preset === "minimal") {
                await page
                  .getByRole("button", { name: "Show preview" })
                  .click();
              }

              await browserExpect(frame.locator("html")).toHaveAttribute(
                "data-style-preset",
                preset,
              );
              await browserExpect(
                frame.locator("html"),
                `${preset} preview: received ${layout} snapshot`,
              ).toHaveAttribute("data-preview-layout", layout);
              await browserExpect(frame.locator("html")).toHaveAttribute(
                "data-preview-title",
                title,
              );

              if (layout === "HOME") {
                await browserExpect(
                  frame.locator("[data-blog-home]"),
                  await browserDiagnostics(page, errors),
                ).toBeVisible();
                await browserExpect(
                  frame.locator("[data-blog-home-lead]"),
                ).toBeVisible();
                await browserExpect(
                  frame.locator("[data-blog-home-support]"),
                ).toBeVisible();
                await browserExpect(
                  frame.getByRole("heading", { name: title }),
                ).toHaveCount(0);
              } else {
                await browserExpect(
                  frame.getByRole("heading", { name: title }),
                ).toBeVisible();
              }

              await browserExpect(
                frame.getByText("Preview editorial introduction"),
              ).toBeVisible();

              if (layout === "POSTS") {
                await browserExpect(
                  frame.locator("[data-blog-posts-archive]"),
                ).toBeVisible();
                await browserExpect(
                  frame.locator("[data-blog-posts-archive] a").first(),
                ).toBeVisible();
              }

              if (layout === "GALLERY") {
                await browserExpect(
                  frame.getByText(
                    preset === "minimal" ? /Ez a gal/ : /gallery is empty/i,
                  ),
                ).toBeVisible();
              }

              if (preset === "minimal") {
                await browserExpect(frame.locator("html")).toHaveAttribute(
                  "lang",
                  "hu",
                );
                await page
                  .getByRole("button", { name: "Show editing" })
                  .click();
              }
            }),
          );

          expect(
            (
              await http(
                `/api/public/pages/${previewSlug}`,
                "GET",
                undefined,
                "",
              )
            ).status,
          ).toBe(404);
          expect(
            (await db.page.findUniqueOrThrow({ where: { id: previewPage.id } }))
              .title,
          ).toBe("Preview saved title");
        } finally {
          await context.close();
        }
      },
      180000,
    );
  });
}
