import {
  ContentRecordSchema,
  EditorialPageSchema,
  HomepageSelectionSchema,
  TagSchema,
} from "@nextpress/shared/api-contracts";
import { pageLayouts } from "@nextpress/shared/content";
import { OAUTH_PROVIDERS } from "@nextpress/shared/oauth-providers";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { adminPassword, currentAdminEmail } from "./admin-session";

const web = "http://localhost:49200";
const api = "http://localhost:49202";
const headers = {
  origin: "http://localhost:49201",
  "content-type": "application/json",
};

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

test("edits page types and routes only the eligible homepage", async ({
  page,
  request,
}) => {
  await signIn(page);
  const suffix = randomUUID().slice(0, 8);

  const homepageSelectionResponse = await page.request.get(
    "/api/pages?select=homepage",
  );
  expect(homepageSelectionResponse.status()).toBe(200);
  const homepageSelection = HomepageSelectionSchema.parse(
    await homepageSelectionResponse.json(),
  );
  // The installation creates the Homepage; ordinary page creation never does.
  const recordId = homepageSelection.id;

  if (!recordId) {
    throw new Error(
      "The installation must create the Homepage before this test runs",
    );
  }

  const details = await page.request.get(`/api/pages/${recordId}`);
  expect(details.status()).toBe(200);
  const response = await details.json();

  const existing =
    typeof response === "object" && response !== null && "item" in response
      ? EditorialPageSchema.parse(response.item)
      : null;

  if (!existing) {
    throw new Error("Homepage details did not include a page");
  }

  const home = {
    type: "PAGE" as const,
    title: existing.title,
    slug: existing.slug,
    layout: existing.type,
  };
  const workingVersion = existing.workingVersion;

  expect((await request.get(`${api}/api/public/home`)).status()).toBe(200);
  await page.goto(`${web}/en`);
  await expect(
    page.getByRole("heading", { name: "Latest from the publication" }),
  ).toBeVisible();

  await page.goto(`/admin/pages/${recordId}`);
  // The Pages route forwards the Homepage to its dedicated editor, which has no Page type field.
  await expect(page).toHaveURL(/\/admin\/homepage$/);
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  await expect(preview.locator("[data-home]")).toBeVisible();
  await expect(preview.getByRole("heading", { name: home.title })).toHaveCount(
    0,
  );
  await page.getByLabel("Preview language").selectOption("hu");
  await expect(preview.locator("html")).toHaveAttribute("lang", "hu");
  await expect(preview.locator("[data-home]")).toBeVisible();
  await page.getByRole("button", { name: "Close Live Preview" }).click();
  await page.getByLabel("Status", { exact: true }).selectOption("PUBLISHED");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Page updated.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Admin language: English" }).click();
  await page.getByRole("menuitemradio", { name: "Magyar" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Admin nyelve: Magyar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Admin nyelve: Magyar" }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();

  await page.goto(`${web}/en`);
  await expect(page.locator("[data-home]")).toBeVisible();
  await expect(page.getByRole("heading", { name: home.title })).toHaveCount(0);
  await page.goto(`${web}/hu`);
  await expect(page.locator("[data-home]")).toBeVisible();
  await expect(page.getByRole("heading", { name: home.title })).toHaveCount(0);
  await page.goto(`${web}/en/pages/${home.slug}`);
  await expect(page.getByRole("heading", { name: home.title })).toBeVisible();

  const anonymous = await request.post(`${api}/api/pages`, {
    headers,
    data: {
      ...home,
      slug: `anonymous-browser-home-${suffix}`,
      status: "PUBLISHED",
    },
  });
  expect(anonymous.status()).toBe(401);

  const conflict = await page.request.post("/api/pages", {
    headers,
    data: {
      ...home,
      slug: `second-browser-home-${suffix}`,
      status: "PUBLISHED",
    },
  });
  expect(conflict.status()).toBe(409);
  expect(await conflict.json()).toEqual({
    code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    error:
      "The Homepage is created during installation and cannot be assigned to another page.",
  });

  // The Homepage stays published, so moving it to draft is refused.
  const withdrawal = await page.request.put(`/api/pages/${recordId}`, {
    headers,
    data: { status: "DRAFT", expectedVersion: workingVersion + 1 },
  });
  expect(withdrawal.status()).toBe(409);
  expect(await withdrawal.json()).toEqual({
    code: "PROTECTED_HOMEPAGE_STATUS",
    error: "The Homepage cannot be moved to draft.",
  });
  expect((await request.get(`${api}/api/public/home`)).status()).toBe(200);

  const scheduled = await page.request.post("/api/pages", {
    headers,
    data: {
      ...home,
      slug: `scheduled-browser-home-${suffix}`,
      status: "PUBLISHED",
      publishedAt: "2099-11-20T12:00:00Z",
    },
  });
  expect(scheduled.status()).toBe(409);
  expect((await request.get(`${api}/api/public/home`)).status()).toBe(200);

  const currentHome = await page.request.get(`/api/pages/${recordId}`);
  const withdrawn = EditorialPageSchema.parse((await currentHome.json()).item);

  const protectedConversion = await page.request.put(`/api/pages/${recordId}`, {
    headers,
    data: {
      layout: pageLayouts.gallery,
      expectedVersion: withdrawn.workingVersion,
    },
  });
  expect(protectedConversion.status()).toBe(409);
  expect(await protectedConversion.json()).toEqual({
    code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    error: "The Homepage cannot change its page type.",
  });

  const regular = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      title: "Browser Gallery",
      slug: `browser-gallery-${suffix}`,
      layout: pageLayouts.standard,
      status: "DRAFT",
    },
  });
  expect(regular.status()).toBe(201);
  const regularPage = ContentRecordSchema.parse(await regular.json());

  // An ordinary page cannot be converted into the Homepage, even when the Homepage slot is free.
  const toHomepage = await page.request.put(`/api/pages/${regularPage.id}`, {
    headers,
    data: {
      layout: pageLayouts.home,
      expectedVersion: regularPage.workingVersion,
    },
  });
  expect(toHomepage.status()).toBe(409);
  expect(await toHomepage.json()).toEqual({
    code: "PROTECTED_SYSTEM_PAGE_IDENTITY",
    error:
      "The Homepage is created during installation and cannot be assigned to another page.",
  });

  await page.goto(`/admin/pages/${regularPage.id}`);
  await page.getByLabel("Page type").selectOption(pageLayouts.gallery);
  await page.getByLabel("Status", { exact: true }).selectOption("PUBLISHED");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Page updated.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Page type")).toHaveValue(pageLayouts.gallery);

  await page.goto(`${web}/en/pages/${regularPage.slug}`);
  await expect(page.getByText("This gallery is empty.")).toBeVisible();
});

test("saves a Posts page tag filter and paginates matching published posts", async ({
  page,
}) => {
  await signIn(page);
  const suffix = randomUUID().slice(0, 8);
  const tagName = `Browser listing tag ${suffix}`;
  const listingSlug = `browser-posts-listing-${suffix}`;
  const listingTitle = `Browser Posts Listing ${suffix}`;

  const tagResponse = await page.request.post("/api/tags", {
    headers,
    data: { name: tagName },
  });
  expect(tagResponse.ok()).toBe(true);
  const { id: tagId } = TagSchema.parse(await tagResponse.json());

  for (const fixture of [
    {
      title: "Matching entry one",
      slug: `matching-entry-one-${suffix}`,
      status: "PUBLISHED",
      tagIds: [tagId],
    },
    {
      title: "Matching entry two",
      slug: `matching-entry-two-${suffix}`,
      status: "PUBLISHED",
      tagIds: [tagId],
    },
    {
      title: "Excluded tagged draft",
      slug: `excluded-tagged-draft-${suffix}`,
      status: "DRAFT",
      tagIds: [tagId],
    },
    {
      title: "Excluded untagged post",
      slug: `excluded-untagged-post-${suffix}`,
      status: "PUBLISHED",
      tagIds: [],
    },
  ]) {
    const response = await page.request.post("/api/post", {
      headers,
      data: { type: "POST", ...fixture },
    });
    expect(response.status()).toBe(201);
  }

  const settings = await page.request.put("/api/admin/settings", {
    headers,
    data: {
      siteName: "Disposable publication",
      siteDescription: "Browser page type acceptance",
      siteUrl: web,
      ogImageUrl: "",
      defaultUserRole: "SUBSCRIBER",
      postListingMode: "PAGINATION",
      postsPerPage: 1,
      oauthProviders: OAUTH_PROVIDERS.map((provider) => ({
        provider,
        enabled: false,
        clientId: "",
      })),
    },
  });
  expect(settings.status()).toBe(200);

  await page.goto("/admin/pages/new");
  await page.getByLabel("Title", { exact: true }).fill(listingTitle);
  await page.getByLabel("Page type").selectOption(pageLayouts.posts);
  await page.getByLabel("Filter by tag").fill(tagName);
  await page.getByRole("option", { name: tagName, exact: true }).click();
  await page.getByLabel("Status", { exact: true }).selectOption("PUBLISHED");
  await page
    .getByRole("button", { name: /^(Create|Save)$/, exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  await expect(
    page.getByRole("row", {
      name: new RegExp(`${listingTitle}.*Posts Page`),
    }),
  ).toBeVisible();

  await page.goto(`${web}/en/pages/${listingSlug}`);
  await expect(page.getByRole("heading", { name: listingTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: /Matching entry/ })).toHaveCount(
    1,
  );
  const first = await page
    .getByRole("link", { name: /Matching entry/ })
    .getAttribute("href");
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/en/pages/${listingSlug}\\?page=2$`),
  );
  await expect(page.getByRole("link", { name: /Matching entry/ })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("link", { name: /Matching entry/ }),
  ).not.toHaveAttribute("href", first ?? "");
  await expect(page.getByRole("link", { name: "Next page" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Excluded/ })).toHaveCount(0);
});
