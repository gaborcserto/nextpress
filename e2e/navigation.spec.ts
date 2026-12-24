import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import {
  ContentRecordSchema,
  NavigationMenuListSchema,
} from "@nextpress/shared/api-contracts";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { adminPassword, currentAdminEmail } from "./admin-session";

const web = "http://localhost:49200";
const headers = {
  origin: "http://localhost:49201",
  "content-type": "application/json",
};

test("publishes nested Page links through the managed header", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const hydrationErrors: string[] = [];
  page.on("pageerror", (error) => {
    if (/hydration|did not match/i.test(error.message)) {
      hydrationErrors.push(error.message);
    }
  });

  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });

  async function createPage(slug: string, title: string) {
    const response = await page.request.post("/api/pages", {
      headers,
      data: {
        type: "PAGE",
        slug,
        title,
        layout: "STANDARD",
        status: "PUBLISHED",
      },
    });

    expect(response.status()).toBe(201);

    return ContentRecordSchema.parse(await response.json());
  }

  const suffix = randomUUID().slice(0, 8);
  const parentSlug = `nav-company-${suffix}`;
  const childSlug = `nav-team-${suffix}`;
  const parent = await createPage(parentSlug, "Navigation Company");
  const child = await createPage(childSlug, "Navigation Team");

  const hierarchy = await page.request.put("/api/admin/page-hierarchy", {
    headers,
    data: {
      id: child.id,
      parentId: parent.id,
      siblingOrder: 0,
      previousParentId: null,
      previousSiblingOrder: 0,
    },
  });
  expect(hierarchy.status()).toBe(200);

  const response = await page.request.get("/api/admin/navigation");

  const menu = NavigationMenuListSchema.parse(await response.json()).find(
    ({ locations }) => locations.includes("header"),
  );

  if (!menu) {
    throw new Error("Missing migrated header");
  }

  const releaseHeader = await page.request.post("/api/admin/navigation", {
    headers,
    data: {
      action: "update",
      id: menu.id,
      version: menu.version,
      menu: { name: menu.name, locations: [], items: menu.items },
    },
  });
  expect(releaseHeader.status()).toBe(200);

  const saved = await page.request.post("/api/admin/navigation", {
    headers,
    data: {
      action: "create",
      menu: {
        name: "Managed Header",
        locations: menu.locations,
        items: [
          ...menu.items,
          {
            id: "company",
            label: "Company links",
            value: "",
            parentId: null,
            kind: "group",
            newTab: false,
          },
        ],
      },
    },
  });
  expect(saved.status()).toBe(201);

  await page.goto("/admin/settings/menus");
  await page.getByRole("checkbox", { name: new RegExp(child.title) }).check();
  await page
    .getByRole("heading", { name: "Pages", exact: true })
    .locator("xpath=..")
    .getByRole("button", { name: "Add selected", exact: true })
    .click();
  const pageItem = page.locator("li[data-sortable-id]").filter({
    has: page.getByRole("heading", { name: child.title, exact: true }),
  });
  await pageItem.locator("summary").click();
  const parentItem = pageItem.getByLabel("Parent item");
  await parentItem.selectOption({ label: "Company links" });
  await expect(parentItem).toBeFocused();
  await expect(
    page.getByRole("status").filter({ hasText: "Item level changed." }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Custom link" }).click();
  const customItem = page.locator("li[data-sortable-id]").last();
  await customItem.locator("summary").click();
  await customItem.getByLabel("Item label").fill("Navigation example");
  await customItem.getByLabel("Link URL").fill("https://example.com");
  await customItem.getByLabel("Open in new tab").check();
  await customItem
    .getByRole("button", { name: "Drag menu item to reorder" })
    .press("ArrowUp");
  await expect(
    page.getByRole("status").filter({
      hasText: "Moved Navigation example up",
    }),
  ).toBeVisible();
  const externalItem = page
    .locator("li")
    .filter({
      has: page.locator(
        'input[aria-label="Item label"][value="Navigation example"]',
      ),
    })
    .last();
  await externalItem
    .getByRole("button", { name: "Drag menu item to reorder" })
    .press("ArrowDown");
  await expect(
    page.getByRole("status").filter({
      hasText: "Moved Navigation example down",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Menu saved." }),
  ).toBeVisible();

  const menuList = await page.request.get("/api/admin/navigation");

  const footer = NavigationMenuListSchema.parse(await menuList.json()).find(
    ({ locations }) => locations.includes("footer"),
  );

  if (!footer) {
    throw new Error("Missing migrated footer");
  }

  const releaseFooter = await page.request.post("/api/admin/navigation", {
    headers,
    data: {
      action: "update",
      id: footer.id,
      version: footer.version,
      menu: { name: footer.name, items: footer.items, locations: [] },
    },
  });
  expect(releaseFooter.status()).toBe(200);

  const auxiliary = await page.request.post("/api/admin/navigation", {
    headers,
    data: {
      action: "create",
      menu: {
        name: "Auxiliary navigation",
        locations: ["footer", "sidebar"],
        items: [
          {
            id: "aux",
            label: "Auxiliary link",
            value: "/posts",
            parentId: null,
            kind: "internal",
            newTab: false,
          },
        ],
      },
    },
  });
  expect(auxiliary.status()).toBe(201);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${web}/en/${parentSlug}/${childSlug}`);
  await expect(page.getByRole("heading", { name: child.title })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "Auxiliary link" }),
  ).toHaveAttribute("href", "/en/posts");
  const externalLink = page.getByRole("link", { name: "Navigation example" });
  await expect(externalLink).toHaveAttribute("target", "_blank");
  await expect(externalLink).toHaveAttribute("rel", "noopener noreferrer");
  const disclosure = page.getByText("Company links", { exact: true });

  await disclosure.focus();
  await page.keyboard.press("Enter");
  const nestedLink = page.getByRole("link", { name: child.title });

  await expect(nestedLink).toHaveAttribute("aria-current", "page");
  await nestedLink.focus();
  await page.keyboard.press("Escape");
  await expect(disclosure).toBeFocused();
  await expect(nestedLink).toBeHidden();

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );

    expect(overflow).toBe(false);
  }

  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByRole("button", { name: /open navigation/i }).click();
  await disclosure.click();
  await expect(nestedLink).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nestedLink).toBeHidden();

  for (const template of ["minimal"] as const) {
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

    await page.goto(`${web}/hu/${parentSlug}/${childSlug}`);
    await expect(
      page.getByRole("heading", { name: child.title }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "hu");
    await expect(page.locator("html")).toHaveAttribute(
      "data-website-template",
      template,
    );
    // The sidebar belongs to the home view in both templates; article and page views stay full width.
    await expect(
      page.getByRole("navigation", { name: "Oldalsáv" }),
    ).toHaveCount(0);

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const documentWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(
        documentWidth,
        `${template} Page at ${width}px`,
      ).toBeLessThanOrEqual(width);
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/admin/pages/${child.id}`);
  await page.getByRole("button", { name: "Live Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Public frontend preview"]');
  const previewFooter = preview.getByRole("navigation", { name: "Footer" });
  const previewTitle = `${child.title} preview draft`;
  await page.getByLabel("Title", { exact: true }).fill(previewTitle);

  await expect(
    preview.getByRole("heading", { name: previewTitle }),
  ).toBeVisible();
  await expect(
    previewFooter.getByRole("link", { name: "Auxiliary link" }),
  ).toBeVisible();
  await page.getByLabel("Unsaved live updates").uncheck();
  await expect(
    preview.getByRole("heading", { name: child.title }),
  ).toBeVisible();
  await expect(
    previewFooter.getByRole("link", { name: "Auxiliary link" }),
  ).toBeVisible();

  const cyclicMove = await page.request.put("/api/admin/page-hierarchy", {
    headers,
    data: {
      id: parent.id,
      parentId: child.id,
      siblingOrder: 0,
      previousParentId: null,
      previousSiblingOrder: 0,
    },
  });
  expect(cyclicMove.status()).toBe(400);

  const moves = await Promise.all(
    [1, 2].map((siblingOrder) =>
      page.request.put("/api/admin/page-hierarchy", {
        headers,
        data: {
          id: child.id,
          parentId: null,
          siblingOrder,
          previousParentId: parent.id,
          previousSiblingOrder: 0,
        },
      }),
    ),
  );
  expect(moves.map((response) => response.status()).sort()).toEqual([200, 409]);
  expect(
    (await request.get(`${web}/en/${parentSlug}/${childSlug}`)).status(),
  ).toBe(404);
  expect((await request.get(`${web}/en/${childSlug}`)).status()).toBe(200);

  const anonymous = await request.put(
    "http://localhost:49202/api/admin/page-hierarchy",
    {
      headers,
      data: {
        id: child.id,
        parentId: null,
        siblingOrder: 0,
        previousParentId: parent.id,
        previousSiblingOrder: 0,
      },
    },
  );
  expect(anonymous.status()).toBe(401);
  expect(hydrationErrors).toEqual([]);
});
