import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { adminPassword, currentAdminEmail } from "./admin-session";

const origin = "http://localhost:49201";
const password = adminPassword;

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

const mutationHeaders = { origin, "content-type": "application/json" };

async function createPost(page: Page, title: string, slug: string) {
  const response = await page.request.post("/api/post", {
    headers: mutationHeaders,
    data: { type: "POST", status: "DRAFT", slug, title, tagIds: [] },
  });
  expect(response.status()).toBe(201);

  return (await response.json()) as { id: string; workingVersion: number };
}

async function readPost(page: Page, id: string) {
  const response = await page.request.get(`/api/post/${id}`);
  expect(response.status()).toBe(200);

  return (await response.json()).item as {
    status: "DRAFT" | "PUBLISHED";
    slug: string;
    title: string;
    tags: { id: string }[];
  };
}

async function selectRows(page: Page, titles: string[]) {
  for (const title of titles) {
    await page
      .getByRole("checkbox", { name: `Select ${title}`, exact: true })
      .check();
  }

  // Wait for the selection state to reach the bulk toolbar before the next bulk action uses it.
  await expect(
    page.getByRole("group", { name: "Selected items" }).getByRole("status"),
  ).toHaveText(`${titles.length} selected`);
}

async function confirmInDialog(page: Page, name: string) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name, exact: true })
    .click();
  // Bulk actions clear the selection when the server response is applied, which can
  // happen after the notice and database state are visible. Wait for that client update
  // so the next selection is not dropped by it.
  await expect(
    page.getByRole("group", { name: "Selected items" }),
  ).toBeHidden();
}

test("@critical bulk publish, move to draft and add tag update every selected Post", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const suffix = randomUUID().slice(0, 8);
  await signIn(page);
  const first = await createPost(
    page,
    `Bulk ${suffix} one`,
    `bulk-${suffix}-one`,
  );

  const second = await createPost(
    page,
    `Bulk ${suffix} two`,
    `bulk-${suffix}-two`,
  );

  const tagResponse = await page.request.post("/api/tags", {
    headers: mutationHeaders,
    data: { name: `Bulk tag ${suffix}` },
  });
  expect(tagResponse.status()).toBe(201);
  const tag = (await tagResponse.json()) as { id: string; name: string };

  await page.goto(`/admin/posts?q=${suffix}`);
  await selectRows(page, [`Bulk ${suffix} one`, `Bulk ${suffix} two`]);

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "2 selected items will be published.",
  );
  await confirmInDialog(page, "Publish");
  await expect(page.getByText("2 updated.", { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await readPost(page, first.id)).status)
    .toBe("PUBLISHED");
  await expect
    .poll(async () => (await readPost(page, second.id)).status)
    .toBe("PUBLISHED");

  await selectRows(page, [`Bulk ${suffix} one`, `Bulk ${suffix} two`]);
  await page
    .getByRole("button", { name: "Move to draft", exact: true })
    .click();
  await confirmInDialog(page, "Move to draft");
  await expect(page.getByText("2 updated.", { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await readPost(page, first.id)).status)
    .toBe("DRAFT");
  await expect
    .poll(async () => (await readPost(page, second.id)).status)
    .toBe("DRAFT");

  await selectRows(page, [`Bulk ${suffix} one`, `Bulk ${suffix} two`]);
  await page.getByRole("button", { name: "Add tag", exact: true }).click();
  const tagChoice = page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Tag" });
  await tagChoice.selectOption({ label: tag.name });
  await expect(page.getByRole("dialog")).toContainText(
    "2 selected posts will receive this tag.",
  );
  await confirmInDialog(page, "Add tag");
  await expect(page.getByText("2 updated.", { exact: true })).toBeVisible();
  await expect
    .poll(async () => (await readPost(page, first.id)).tags.map(({ id }) => id))
    .toEqual([tag.id]);
  await expect
    .poll(async () =>
      (await readPost(page, second.id)).tags.map(({ id }) => id),
    )
    .toEqual([tag.id]);
});

test("bulk publish reports the item whose version changed after the list loaded", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8);
  await signIn(page);
  const current = await createPost(
    page,
    `Stale ${suffix} current`,
    `stale-${suffix}-current`,
  );

  const stale = await createPost(
    page,
    `Stale ${suffix} changed`,
    `stale-${suffix}-changed`,
  );

  await page.goto(`/admin/posts?q=${suffix}`);
  await selectRows(page, [
    `Stale ${suffix} current`,
    `Stale ${suffix} changed`,
  ]);

  const bump = await page.request.put(`/api/post/${stale.id}`, {
    headers: mutationHeaders,
    data: {
      expectedVersion: stale.workingVersion,
      title: `Stale ${suffix} edited`,
    },
  });
  expect(bump.status()).toBe(200);

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await confirmInDialog(page, "Publish");

  await expect(
    page.getByText("1 could not be updated. 1 updated.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      `Stale ${suffix} changed: The item changed after the list loaded.`,
    ),
  ).toBeVisible();
  expect((await readPost(page, current.id)).status).toBe("PUBLISHED");
  expect((await readPost(page, stale.id)).status).toBe("DRAFT");
});

test("duplicate opens a new draft copy of a published Post", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8);
  await signIn(page);
  const source = await createPost(page, `Copy ${suffix}`, `copy-${suffix}`);

  const published = await page.request.put(`/api/post/${source.id}`, {
    headers: mutationHeaders,
    data: { expectedVersion: source.workingVersion, status: "PUBLISHED" },
  });
  expect(published.status()).toBe(200);

  await page.goto(`/admin/posts?q=${suffix}`);
  await page
    .getByRole("group", { name: `Actions for Copy ${suffix}` })
    .getByRole("button", { name: "Duplicate", exact: true })
    .click();

  await page.waitForURL(
    (url) =>
      url.pathname.startsWith("/admin/posts/") &&
      !url.pathname.endsWith(`/${source.id}`),
  );
  const copyId = new URL(page.url()).pathname.split("/").pop() ?? "";
  const copy = await readPost(page, copyId);

  expect(copy).toMatchObject({
    status: "DRAFT",
    slug: `copy-${suffix}-copy`,
    title: `Copy ${suffix}`,
  });
  await expect(
    page.getByRole("textbox", { name: "Title", exact: true }),
  ).toHaveValue(`Copy ${suffix}`);
});
