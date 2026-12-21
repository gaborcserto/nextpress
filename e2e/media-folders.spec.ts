import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

import { adminPassword, currentAdminEmail } from "./admin-session";

const screenshotDirectory = ".notes/admin-redesign/media-02d-visual";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
  "base64",
);

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await setThemeCookie(page, "Light");
  await page.reload();
  await waitForHydration(page);
  await page.keyboard.press("Escape");

  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

async function setThemeCookie(page: Page, theme: "Light" | "Dark") {
  await page.context().addCookies([
    {
      name: "theme",
      value: theme.toLowerCase(),
      url: new URL(page.url()).origin,
    },
  ]);
}

async function waitForHydration(page: Page) {
  const themeTrigger = page.getByRole("button", { name: /^Theme:/ });
  await expect
    .poll(async () => {
      if ((await themeTrigger.getAttribute("aria-expanded")) === "true") {
        return true;
      }

      await themeTrigger.press("ArrowDown");

      return (await themeTrigger.getAttribute("aria-expanded")) === "true";
    })
    .toBe(true);
}

async function createFolder(page: Page, name: string) {
  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Folder name").fill(name);
  await dialog.getByRole("button", { name: "Save folder" }).click();
  await expect(dialog).toBeHidden();
}

async function selectTheme(page: Page, theme: "Light" | "Dark") {
  await setThemeCookie(page, theme);
  await page.reload();
  await waitForHydration(page);
  await page.keyboard.press("Escape");
}

async function expectEmptyFolder(page: Page) {
  const emptyState = page.getByRole("status").filter({
    has: page.getByRole("heading", { name: "No media in this folder" }),
  });
  await expect(emptyState).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: /^Loading media/ }),
  ).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("status").filter({ hasText: /^Loading media/ }),
  ).toHaveCount(0);
  await expect(emptyState).toBeVisible();
}

async function saveScreenshot(page: Page, name: string) {
  mkdirSync(screenshotDirectory, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const viewport = page.viewportSize();

  if (viewport) {
    await page.mouse.move(viewport.width - 1, viewport.height - 1);
  }

  await page.screenshot({
    path: `${screenshotDirectory}/${test.info().project.name}-${name}.png`,
    fullPage: true,
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

async function openFolderActions(page: Page, folderName: string) {
  await page
    .getByRole("button", { name: `Folder actions: ${folderName}` })
    .click();
}

async function confirmFolderDeletion(page: Page) {
  await page.getByRole("menuitem", { name: "Delete folder" }).click();
  await page
    .getByRole("dialog", { name: "Delete folder" })
    .getByRole("button", { name: "Delete folder" })
    .click();
}

test("@cross-browser organizes folders and preserves media while showing responsive states", async ({
  page,
}) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(10_000);
  await signIn(page);
  await page.goto("/admin/media");
  await expect(
    page.getByRole("heading", { name: "Media Library" }),
  ).toBeVisible();
  await waitForHydration(page);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 1000 });

  const parentName = `Events ${test.info().project.name}`;
  const childName = `Selected ${test.info().project.name}`;
  const filename = `folder-${test.info().project.name}.png`;
  const folders = page.getByRole("list", { name: "Folders" });

  await createFolder(page, parentName);
  await folders
    .getByRole("button", { name: new RegExp(`^${parentName}`) })
    .click();
  await expect(
    page
      .getByRole("navigation", { name: "Folder navigation" })
      .getByText(parentName),
  ).toHaveAttribute("aria-current", "page");

  await createFolder(page, childName);
  await folders
    .getByRole("button", { name: new RegExp(`^${childName}`) })
    .click();
  await expectEmptyFolder(page);
  await saveScreenshot(page, "empty-folder-light-desktop");

  const dropTarget = page.getByRole("heading", {
    name: "No media in this folder",
  });
  await dropTarget.evaluate(
    (element, input) => {
      const dataTransfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(input.base64), (character) =>
        character.charCodeAt(0),
      );
      dataTransfer.items.add(
        new File([bytes], input.filename, { type: "image/png" }),
      );
      dataTransfer.items.add(
        new File([bytes], `${input.filename.replace(".png", "-second.png")}`, {
          type: "image/png",
        }),
      );
      element.dispatchEvent(
        new DragEvent("dragenter", { bubbles: true, dataTransfer }),
      );
      element.dispatchEvent(
        new DragEvent("dragover", { bubbles: true, dataTransfer }),
      );
    },
    { base64: png.toString("base64"), filename },
  );
  await expect(
    page.getByText("Drop files to upload", { exact: true }),
  ).toBeVisible();
  const uploadResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/media") &&
      response.request().method() === "POST" &&
      response.request().postDataJSON().filename === filename,
  );
  const secondUpload = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/media") &&
      response.request().method() === "POST" &&
      response.request().postDataJSON().filename ===
        filename.replace(".png", "-second.png"),
  );
  await dropTarget.evaluate(
    (element, input) => {
      const dataTransfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(input.base64), (character) =>
        character.charCodeAt(0),
      );
      dataTransfer.items.add(
        new File([bytes], input.filename, { type: "image/png" }),
      );
      dataTransfer.items.add(
        new File([bytes], input.filename.replace(".png", "-second.png"), {
          type: "image/png",
        }),
      );
      element.dispatchEvent(
        new DragEvent("drop", { bubbles: true, dataTransfer }),
      );
    },
    { base64: png.toString("base64"), filename },
  );
  const uploaded = await uploadResponse;
  expect(uploaded.ok()).toBe(true);
  const asset = (await uploaded.json()) as { id: string; url: string };
  await expect(
    page.getByRole("button", { name: /folder-.*-second\.png/ }),
  ).toBeVisible();
  const secondUploaded = await secondUpload;
  expect(secondUploaded.ok()).toBe(true);
  const secondAsset = (await secondUploaded.json()) as { id: string };
  await expect(
    page.getByRole("button", {
      name: `${filename} Missing alt text`,
      exact: true,
    }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await saveScreenshot(page, "uploaded-mobile-light");
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.getByRole("button", { name: "Select media" }).click();
  const mediaBeforeMoveResponse = await page.request.get(
    `/api/media/${asset.id}/metadata`,
  );
  expect(mediaBeforeMoveResponse.status()).toBe(200);
  const mediaBeforeMove = (await mediaBeforeMoveResponse.json()) as {
    id: string;
    url: string;
    variants: { id: string; url: string; width: number; height: number }[];
  };

  const secondMediaBeforeMoveResponse = await page.request.get(
    `/api/media/${secondAsset.id}/metadata`,
  );
  expect(secondMediaBeforeMoveResponse.status()).toBe(200);
  const secondMediaBeforeMove =
    (await secondMediaBeforeMoveResponse.json()) as typeof mediaBeforeMove;

  const mediaSelection = page
    .locator("button[aria-pressed]")
    .filter({ hasText: filename });
  await mediaSelection.click();
  await expect(mediaSelection).toHaveAttribute("aria-pressed", "true");
  const secondSelection = page
    .locator("button[aria-pressed]")
    .filter({ hasText: `${filename.replace(".png", "-second.png")}` });
  await secondSelection.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Selected: 2" }),
  ).toBeVisible();
  await saveScreenshot(page, "selected-media-light-desktop");

  await page
    .getByRole("navigation", { name: "Folder navigation" })
    .getByRole("button", { name: parentName })
    .click();
  const childCard = folders
    .getByRole("listitem")
    .filter({ hasText: childName });
  await openFolderActions(page, childName);
  await page.getByRole("menuitem", { name: "Delete folder" }).click();
  const deleteConfirmation = page.getByRole("dialog", {
    name: "Delete folder",
  });
  await expect(deleteConfirmation).toContainText("Only empty folders");
  await deleteConfirmation
    .getByRole("button", { name: "Delete folder" })
    .click();
  await expect(deleteConfirmation.getByRole("alert")).toBeVisible();
  await deleteConfirmation.getByRole("button", { name: "Cancel" }).click();
  const preservedAsset = await page.request.get(
    `/api/media/${asset.id}/metadata`,
  );
  expect(preservedAsset.status()).toBe(200);

  await childCard
    .getByRole("button", { name: new RegExp(`^${childName}`) })
    .click();
  await expect(mediaSelection).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Move selected" }).click();
  const assetMoveDialog = page.getByRole("dialog", { name: "Move selected" });
  await assetMoveDialog
    .getByRole("navigation", { name: "Choose a destination folder" })
    .getByRole("button", { name: "All media" })
    .click();
  await assetMoveDialog
    .getByRole("button", { name: "Choose this folder" })
    .click();
  await assetMoveDialog.getByRole("button", { name: "Move selected" }).click();
  await expect(assetMoveDialog).toBeHidden();
  const mediaAfterMoveResponse = await page.request.get(
    `/api/media/${asset.id}/metadata`,
  );
  expect(mediaAfterMoveResponse.status()).toBe(200);
  const mediaAfterMove =
    (await mediaAfterMoveResponse.json()) as typeof mediaBeforeMove;
  expect(mediaAfterMove).toMatchObject({
    id: mediaBeforeMove.id,
    url: mediaBeforeMove.url,
    variants: mediaBeforeMove.variants,
  });
  const secondMediaAfterMoveResponse = await page.request.get(
    `/api/media/${secondAsset.id}/metadata`,
  );
  expect(secondMediaAfterMoveResponse.status()).toBe(200);
  const secondMediaAfterMove =
    (await secondMediaAfterMoveResponse.json()) as typeof mediaBeforeMove;
  expect(secondMediaAfterMove).toMatchObject({
    id: secondMediaBeforeMove.id,
    url: secondMediaBeforeMove.url,
    variants: secondMediaBeforeMove.variants,
  });
  await expect(mediaSelection).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Folder navigation" })
    .getByRole("button", { name: "All media" })
    .click();
  await expect(
    folders.getByRole("button", { name: new RegExp(`^${parentName}`) }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: `${filename} Missing alt text`,
      exact: true,
    }),
  ).toBeVisible();
  await saveScreenshot(page, "populated-root-light-desktop");
  await selectTheme(page, "Dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await saveScreenshot(page, "populated-root-dark-mobile");

  const rootBeforeMove = await page.request.get("/api/media/library?kind=all");
  const rootAssets = (await rootBeforeMove.json()) as {
    items: { id: string }[];
  };
  expect(rootAssets.items.map(({ id }) => id)).toEqual(
    expect.arrayContaining([asset.id, secondAsset.id]),
  );

  await folders
    .getByRole("button", { name: new RegExp(`^${parentName}`) })
    .click();
  await openFolderActions(page, childName);
  await page.getByRole("menuitem", { name: "Move folder" }).click();
  const moveDialog = page.getByRole("dialog", { name: "Move folder" });
  await moveDialog
    .getByRole("navigation", { name: "Choose a destination folder" })
    .getByRole("button", { name: "All media" })
    .click();
  await moveDialog.getByRole("button", { name: "Choose this folder" }).click();
  await moveDialog.getByRole("button", { name: "Save folder" }).click();
  await expect(moveDialog).toBeHidden();
  await expect(childCard).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Folder navigation" })
    .getByRole("button", { name: "All media" })
    .click();
  await folders
    .getByRole("button", { name: new RegExp(`^${childName}`) })
    .click();
  await expectEmptyFolder(page);
  await page
    .getByRole("navigation", { name: "Folder navigation" })
    .getByRole("button", { name: "All media" })
    .click();
  const childRootCard = folders.getByRole("listitem").filter({
    has: page.getByRole("button", { name: new RegExp(`^${childName}`) }),
  });
  await openFolderActions(page, childName);
  await confirmFolderDeletion(page);
  await expect(childRootCard).toHaveCount(0);

  const parentCard = folders.getByRole("listitem").filter({
    has: page.getByRole("button", { name: new RegExp(`^${parentName}`) }),
  });
  await openFolderActions(page, parentName);
  await confirmFolderDeletion(page);
  await expect(parentCard).toHaveCount(0);
});
