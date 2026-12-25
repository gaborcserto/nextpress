import {
  EditorialPageSchema,
  EditorialPostSchema,
} from "@nextpress/shared/api-contracts";
import { RevisionListSchema } from "@nextpress/shared/revisions";
import {
  expect,
  test,
  type APIResponse,
  type Page,
  type Request,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

const adminOrigin = "http://localhost:49201";
const publicOrigin = "http://localhost:49200";
const headers = { origin: adminOrigin, "content-type": "application/json" };
const providerHosts = [
  "player.vimeo.com",
  "www.youtube-nocookie.com",
  "vimeo.com",
  "www.youtube.com",
];

const youtubeUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const vimeoUrl = "https://vimeo.com/76979871";

/** Admin detail responses wrap the editorial record as { item }; its content is the validated block list. */
async function postRecord(response: APIResponse) {
  expect(response.status()).toBe(200);

  return EditorialPostSchema.parse((await response.json()).item);
}

async function pageRecord(response: APIResponse) {
  expect(response.status()).toBe(200);

  return EditorialPageSchema.parse((await response.json()).item);
}

async function signIn(page: Page) {
  await page.goto(`${adminOrigin}/auth/sign-in`);
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

/** Drives the Embed dialog: a new embed at the caret, or the embed that holds the selection. */
async function setEmbedAddress(
  page: Page,
  address: string,
  submitLabel: "Insert embed" | "Save embed",
) {
  await page.getByRole("button", { name: "Embed", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: "Public content URL" })
    .fill(address);
  await dialog.getByRole("button", { name: submitLabel, exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Representative captures for the verification record; kept in the ignored checkpoint folder. */
function screenshotPath(name: string) {
  const directory = path.resolve(".notes", "embed-completion", "screenshots");
  mkdirSync(directory, { recursive: true });

  return path.join(directory, name);
}

/** The body editor is the Slate content textbox; it is addressed by its accessible name. */
function bodyEditor(page: Page) {
  return page.getByRole("textbox", { name: "Content", exact: true });
}

/** Focuses the body editor with a click before typing, so the Slate selection exists for later inserts. */
async function typeIntoBody(page: Page, text: string) {
  await bodyEditor(page).click();
  await bodyEditor(page).pressSequentially(text);
  await expect(bodyEditor(page)).toContainText(text);
}

/** The editor shows a stored embed as a non-interactive card with its provider and kind. */
function embedCard(page: Page, label: string) {
  return page
    .locator('[contenteditable="true"] [contenteditable="false"]', {
      hasText: label,
    })
    .first();
}

async function trackProviderRequests(page: Page) {
  const requests: string[] = [];
  page.on("request", (request: Request) => {
    if (providerHosts.includes(new URL(request.url()).hostname)) {
      requests.push(request.url());
    }
  });

  return requests;
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("@critical Post body embed: insert, save, reopen, replace, Live Preview, publish, public render, keyboard removal and republish", async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const id = randomUUID().slice(0, 8);
  const title = `Embed post ${id}`;
  const slug = `embed-post-${id}`;

  await page.goto(`${adminOrigin}/admin/posts/new`);
  await page.getByRole("textbox", { name: /^Title/ }).fill(title);
  await page.getByRole("textbox", { name: /^URL/ }).fill(slug);
  await typeIntoBody(page, "Before the embed");
  await setEmbedAddress(page, youtubeUrl, "Insert embed");
  await expect(embedCard(page, "YouTube, Video")).toBeVisible();

  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/post") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  expect((await created).status()).toBe(201);
  await expect(page).toHaveURL(/\/admin\/posts$/);
  await page
    .getByRole("group", { name: `Actions for ${title}` })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/posts\/[^/]+$/);
  const postId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(postId).not.toBe("");

  // Reopened from the saved draft: the stored embed is the persisted reference.
  await expect(embedCard(page, "YouTube, Video")).toBeVisible();
  const stored = await page.request.get(`${adminOrigin}/api/post/${postId}`);
  expect(stored.status()).toBe(200);
  const storedBlocks = (await postRecord(stored)).content;
  expect(
    storedBlocks.some(
      (block) => block.type === "embed" && block.url === youtubeUrl,
    ),
  ).toBe(true);

  // Replace the embed through its card: the dialog opens in edit mode with the stored address.
  await embedCard(page, "YouTube, Video").click();
  await page.getByRole("button", { name: "Embed", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Edit embed" })).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("textbox", { name: "Public content URL" }),
  ).toHaveValue(youtubeUrl);
  await page
    .getByRole("dialog")
    .getByRole("textbox", { name: "Public content URL" })
    .fill(vimeoUrl);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save embed", exact: true })
    .click();
  await expect(embedCard(page, "Vimeo, Video")).toBeVisible();
  await expect(embedCard(page, "YouTube, Video")).toHaveCount(0);

  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/post/${postId}`) &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(embedCard(page, "Vimeo, Video")).toBeVisible();

  await page.screenshot({ path: screenshotPath("admin-editor-embed.png") });

  // Live Preview renders the unsaved and saved embed with the same on-demand placeholder.
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  await expect(
    preview.getByRole("button", { name: "Load Vimeo content" }),
  ).toBeVisible({ timeout: 20_000 });
  await page.screenshot({
    path: screenshotPath("admin-live-preview-embed.png"),
  });
  await page.getByRole("button", { name: "Close Live Preview" }).click();

  // Publish through the API (the status control is covered elsewhere), then render publicly.
  const record = await postRecord(
    await page.request.get(`${adminOrigin}/api/post/${postId}`),
  );

  const providerRequests = await trackProviderRequests(page);

  const publish = await page.request.put(`${adminOrigin}/api/post/${postId}`, {
    headers,
    data: {
      expectedVersion: record.workingVersion,
      status: "PUBLISHED",
      publishedAt: new Date().toISOString(),
    },
  });
  expect(publish.status()).toBe(200);
  await expect
    .poll(async () =>
      (await request.get(`${publicOrigin}/posts/${slug}`)).status(),
    )
    .toBe(200);

  await page.goto(`${publicOrigin}/posts/${slug}`);
  await expect(
    page.getByRole("button", { name: "Load Vimeo content" }),
  ).toBeVisible();
  expect(await page.locator("[data-provider] iframe").count()).toBe(0);
  expect(providerRequests).toEqual([]);

  // Keyboard deletion of the Slate void block: the caret selects the card and Delete removes it.
  await page.goto(`${adminOrigin}/admin/posts/${postId}`);
  await embedCard(page, "Vimeo, Video").click();
  await page.keyboard.press("Delete");
  await expect(embedCard(page, "Vimeo, Video")).toHaveCount(0);
  await expect(bodyEditor(page)).toContainText("Before the embed");

  const republished = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/post/${postId}`) &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await republished).status()).toBe(200);

  const afterRemoval = await page.request.get(
    `${adminOrigin}/api/post/${postId}`,
  );

  const afterBlocks = (await postRecord(afterRemoval)).content;
  expect(afterBlocks.some((block) => block.type === "embed")).toBe(false);

  await page.goto(`${publicOrigin}/posts/${slug}`);
  await expect(
    page.getByRole("button", { name: /^Load .* content$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Before the embed", { exact: true }),
  ).toBeVisible();
});

test("@critical Page body embed: insert, save draft, reopen and publish with a stored Vimeo reference", async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const id = randomUUID().slice(0, 8);
  const title = `Embed page ${id}`;
  const slug = `embed-page-${id}`;

  await page.goto(`${adminOrigin}/admin/pages/new`);
  await page.getByRole("textbox", { name: /^Title/ }).fill(title);
  await page.getByRole("textbox", { name: /^URL/ }).fill(slug);
  await typeIntoBody(page, "Page before the embed");
  await setEmbedAddress(page, vimeoUrl, "Insert embed");
  await expect(embedCard(page, "Vimeo, Video")).toBeVisible();

  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/pages") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  expect((await created).status()).toBe(201);
  await page
    .getByRole("group", { name: `Actions for ${title}` })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/pages\/[^/]+$/);
  const pageId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await expect(embedCard(page, "Vimeo, Video")).toBeVisible();

  const record = await pageRecord(
    await page.request.get(`${adminOrigin}/api/pages/${pageId}`),
  );

  const publish = await page.request.put(`${adminOrigin}/api/pages/${pageId}`, {
    headers,
    data: {
      expectedVersion: record.workingVersion,
      status: "PUBLISHED",
      publishedAt: new Date().toISOString(),
    },
  });
  expect(publish.status()).toBe(200);

  await expect
    .poll(async () =>
      (await request.get(`${publicOrigin}/pages/${slug}`)).status(),
    )
    .toBe(200);
  await page.goto(`${publicOrigin}/pages/${slug}`);
  await expect(
    page.getByRole("button", { name: "Load Vimeo content" }),
  ).toBeVisible();
  await expect(
    page.getByText("Page before the embed", { exact: true }),
  ).toBeVisible();
});

test("@critical Post revision restore brings back a saved embed and publishes it publicly", async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  const id = randomUUID().slice(0, 8);
  const title = `Embed revision ${id}`;
  const slug = `embed-revision-${id}`;

  await page.goto(`${adminOrigin}/admin/posts/new`);
  await page.getByRole("textbox", { name: /^Title/ }).fill(title);
  await page.getByRole("textbox", { name: /^URL/ }).fill(slug);
  await typeIntoBody(page, "Revision before the embed");
  await setEmbedAddress(page, youtubeUrl, "Insert embed");
  await expect(embedCard(page, "YouTube, Video")).toBeVisible();
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/post") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  expect((await created).status()).toBe(201);
  await page
    .getByRole("group", { name: `Actions for ${title}` })
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/posts\/[^/]+$/);
  const postId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

  // Replace the embed and save: the YouTube reference is now only in the earlier revision.
  await embedCard(page, "YouTube, Video").click();
  await page.getByRole("button", { name: "Embed", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit embed" });
  await dialog
    .getByRole("textbox", { name: "Public content URL" })
    .fill(vimeoUrl);
  await dialog.getByRole("button", { name: "Save embed", exact: true }).click();
  await expect(embedCard(page, "Vimeo, Video")).toBeVisible();
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/post/${postId}`) &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await saved).status()).toBe(200);

  // The revision that stored YouTube is found through the revision list, then restored.
  const revisions = RevisionListSchema.parse(
    await (
      await page.request.get(`${adminOrigin}/api/pages/${postId}/revisions`)
    ).json(),
  );
  const youtubeRevision = revisions.revisions.find((revision) =>
    revision.content.includes(youtubeUrl),
  );
  expect(youtubeRevision).toBeDefined();

  await page.goto(`${adminOrigin}/admin/posts/${postId}/revisions`);
  await page
    .getByRole("button", {
      name: `Restore revision ${youtubeRevision?.workingVersion}`,
      exact: true,
    })
    .click();
  await expect(page.getByRole("status").first()).toHaveText(
    "Revision restored as a new draft.",
  );

  // Restoring adds a draft revision that holds the YouTube reference; the live page is unchanged until it is published.
  const afterRestore = RevisionListSchema.parse(
    await (
      await page.request.get(`${adminOrigin}/api/pages/${postId}/revisions`)
    ).json(),
  );
  const restoredRevisions = afterRestore.revisions.filter((revision) =>
    revision.content.includes(youtubeUrl),
  );
  expect(restoredRevisions).toHaveLength(2);
  const restoredRevision = restoredRevisions.find(
    (revision) => revision.id !== youtubeRevision?.id,
  );
  expect(restoredRevision).toBeDefined();

  const publish = await page.request.patch(
    `${adminOrigin}/api/pages/${postId}/revisions`,
    {
      headers,
      data: {
        action: "publish",
        expectedVersion: afterRestore.version,
        revisionId: restoredRevision?.id,
      },
    },
  );
  expect(publish.status()).toBe(200);
  await expect
    .poll(async () =>
      (await request.get(`${publicOrigin}/posts/${slug}`)).status(),
    )
    .toBe(200);
  await page.goto(`${publicOrigin}/posts/${slug}`);
  await expect(
    page.getByRole("button", { name: "Load YouTube content" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Load Vimeo content" }),
  ).toHaveCount(0);
  expect(await page.locator("[data-provider] iframe").count()).toBe(0);
});
