import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

const title =
  "Typography and structured content: a public style guide for layout testing (listing fixture)";
const slug = "typography-and-structured-content-" + "unbroken".repeat(10);
const widths = [320, 375, 390, 430, 600, 640, 768, 820, 1024, 1280, 1440];

async function verifyGeometry(titleLink: Locator) {
  const titleBox = await titleLink.boundingBox();
  expect(titleBox?.width).toBeGreaterThan(0);

  const dimensions = await titleLink.evaluate((link) => {
    const row = link.closest("tr")!;
    const table = link.closest("table")!;
    const surface = table.closest(".admin-adaptive-list")!;
    const toolbar = surface.querySelector(".admin-list-toolbar")!;
    const search = toolbar.querySelector('input[type="search"]')!;
    const modifiedHeader = table.querySelector("thead th:nth-child(5)");
    const actions = Array.from(
      row.querySelectorAll(".admin-table-actions .admin-button"),
    );
    const badges = Array.from(
      table.querySelectorAll(".admin-table-identity .admin-badge"),
    );
    const bounds = surface.getBoundingClientRect();
    const contained = [
      toolbar,
      search,
      table,
      row,
      link,
      ...actions,
      ...badges,
    ].every((element) => {
      const rect = element.getBoundingClientRect();

      return (
        rect.width > 0 &&
        rect.left >= bounds.left - 1 &&
        rect.right <= bounds.right + 1
      );
    });

    return {
      contained,
      toolbarWidth: toolbar.clientWidth,
      panelWidth: surface.clientWidth,
      overflow: [surface, toolbar, table, row].map(
        (element) => element.scrollWidth - element.clientWidth,
      ),
      dateLines: Array.from(row.querySelectorAll("time > span")).every(
        (part) => getComputedStyle(part).whiteSpace === "nowrap",
      ),
      tableDisplay: getComputedStyle(table).display,
      modifiedHeaderWhiteSpace: modifiedHeader
        ? getComputedStyle(modifiedHeader).whiteSpace
        : "missing",
      modifiedHeaderHeight: modifiedHeader?.getBoundingClientRect().height ?? 0,
      contentWidth: surface.clientWidth,
    };
  });

  expect(dimensions.contained).toBe(true);
  expect(dimensions.toolbarWidth).toBe(dimensions.panelWidth);
  expect(Math.max(...dimensions.overflow)).toBeLessThanOrEqual(1);
  expect(dimensions.dateLines).toBe(true);

  // The table's nowrap header rule applies from 48rem (768px); narrower headers may wrap.
  if ((titleLink.page().viewportSize()?.width ?? 0) >= 768) {
    expect(dimensions.modifiedHeaderWhiteSpace).toBe("nowrap");
    // One-line headers are about 40px; 49px allows sub-pixel rounding but rejects a second wrapped line.
    expect(dimensions.modifiedHeaderHeight).toBeLessThanOrEqual(49);
  }

  expect(dimensions.tableDisplay).toBe(
    dimensions.contentWidth < 608 ? "block" : "table",
  );
}

/**
 * Page actions live in the global header's second row, below the breadcrumb
 * row and above the main content title. Below 40rem a lone primary action
 * spans the row; groups and tablet or desktop primaries keep natural width,
 * right-aligned.
 */
async function verifyPageHeader(page: Page, createLabel?: string) {
  const viewportWidth = page.viewportSize()?.width ?? 0;

  const geometry = await page.evaluate((label) => {
    const globalHeader = document.querySelector(".admin-topbar")!;
    const actions = document.querySelector(
      ".admin-header-actions-slot .admin-action-controls",
    )!;
    const pageTitle = document.querySelector(".admin-page-title")!;
    const primary = Array.from(
      actions.querySelectorAll<HTMLElement>(
        ".admin-button-primary, .admin-link-icon-button.admin-button-primary",
      ),
    ).find((button) => !label || button.textContent?.includes(label));
    const headerBounds = globalHeader.getBoundingClientRect();
    const actionsBounds = actions.getBoundingClientRect();
    const titleBounds = pageTitle.getBoundingClientRect();
    const primaryBounds = primary?.getBoundingClientRect();

    return {
      headerWidth: globalHeader.clientWidth,
      headerBottom: headerBounds.bottom,
      titleTop: titleBounds.top,
      actionsTop: actionsBounds.top,
      actionsBottom: actionsBounds.bottom,
      actionsRight: actionsBounds.right,
      actionsWidth: actionsBounds.width,
      lone:
        actions.children.length === 1 && actions.firstElementChild === primary,
      primaryWidth: primaryBounds?.width ?? 0,
      primaryRight: primaryBounds?.right ?? 0,
      primaryLeft: primaryBounds?.left ?? 0,
      mediaMobile: matchMedia("(width < 40rem)").matches,
      direction: getComputedStyle(actions).justifyContent,
      display: getComputedStyle(actions).display,
      flexDirection: getComputedStyle(actions).flexDirection,
      children: Array.from(actions.children).map((child) => ({
        text: child.textContent?.trim().slice(0, 60),
        rect: child.getBoundingClientRect().toJSON(),
      })),
      primaryHeight: primaryBounds?.height ?? 0,
      primaryDescription: primary
        ? `${primary.tagName.toLowerCase()}.${primary.className} min-block-size=${getComputedStyle(primary).minBlockSize}`
        : "none",
    };
  }, createLabel ?? null);

  expect(geometry.primaryWidth).toBeGreaterThan(0);
  expect(
    geometry.primaryHeight,
    geometry.primaryDescription,
  ).toBeGreaterThanOrEqual(40);
  expect(geometry.primaryHeight).toBeLessThanOrEqual(48);

  // The main content title begins below the complete global header.
  expect(geometry.titleTop).toBeGreaterThanOrEqual(geometry.headerBottom);
  expect(geometry.actionsBottom).toBeLessThanOrEqual(geometry.headerBottom);

  if (viewportWidth < 640) {
    if (geometry.lone) {
      expect(
        Math.abs(geometry.primaryWidth - geometry.actionsWidth),
      ).toBeLessThanOrEqual(1);
    }

    return;
  }

  // Tablet and desktop: natural width, right-aligned.
  expect(geometry.primaryWidth).toBeLessThan(geometry.headerWidth * 0.55);
  expect(
    geometry.primaryRight,
    JSON.stringify({ viewportWidth, ...geometry }),
  ).toBeCloseTo(geometry.actionsRight, 0);
}

async function saveEvidence(page: Page, name: string) {
  await page.screenshot({
    path: `.notes/admin-redesign/layout-02/${name}.png`,
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

test("Posts and Pages adapt to the listing width and expose complete truncated values", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);

  for (const [heading, endpoint] of [
    ["Pages", "/api/pages"],
    ["Posts", "/api/post"],
  ] as const) {
    const response = await page.request.post(endpoint, {
      headers: { origin: "http://localhost:49201" },
      data: {
        title,
        slug: `${heading.toLowerCase()}-${slug}`,
        status: "DRAFT",
        ...(heading === "Pages"
          ? { type: "PAGE", layout: "GALLERY" }
          : { type: "POST", tagIds: [] }),
      },
    });
    expect(response.status(), `Create ${heading} fixture`).toBe(201);

    if (heading === "Pages") {
      const { id } = ContentRecordSchema.parse(await response.json());

      const moved = await page.request.put("/api/admin/page-hierarchy", {
        headers: { origin: "http://localhost:49201" },
        data: {
          id,
          parentId: "dev-seed-page-about",
          siblingOrder: 0,
          previousParentId: null,
          previousSiblingOrder: 0,
        },
      });

      expect(moved.status(), "Nest the gallery below About").toBe(200);
    }
  }

  // The Homepage is a singleton that installation creates, so only the Posts system page is added here.
  for (const [name, layout, slug] of [["Posts", "POSTS", "posts"]]) {
    const response = await page.request.post("/api/pages", {
      headers: { origin: "http://localhost:49201" },
      data: { type: "PAGE", title: name, layout, slug, status: "DRAFT" },
    });
    expect(response.status(), `Create ${name} system page fixture`).toBe(201);
  }

  for (const heading of ["Pages", "Posts"]) {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`/admin/${heading.toLowerCase()}`);
    const table = page.getByRole("main").getByRole("table");
    const row = table
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: title, exact: true }) });
    const titleLink = row.getByRole("link", { name: title, exact: true });
    await expect(titleLink).toBeVisible();
    await expect(
      row.getByRole("group", { name: `Actions for ${title}` }),
    ).toBeVisible();
    await expect(
      table.getByRole("columnheader", { name: "Last modified" }),
    ).toBeVisible();
    await expect(
      table.getByRole("columnheader", { name: "Created" }),
    ).toHaveCount(0);
    const updatedAt = row.locator("time");
    await expect(updatedAt).toHaveCount(1);
    await expect(updatedAt).toHaveAttribute("datetime", /.+/);
    await expect(page.getByRole("combobox", { name: "Sort by" })).toBeVisible();
    await verifyGeometry(titleLink);

    const clipped = titleLink.locator(".admin-ellipsis");
    await expect(clipped).toHaveCSS("text-overflow", "ellipsis");
    expect(
      await clipped.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    ).toBe(true);
    await titleLink.focus();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toHaveText(title);
    const tooltipBounds = await tooltip.boundingBox();
    expect(tooltipBounds?.x).toBeGreaterThanOrEqual(0);
    expect(
      (tooltipBounds?.x ?? 0) + (tooltipBounds?.width ?? 0),
    ).toBeLessThanOrEqual(768);
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await titleLink.blur();
    await titleLink.dispatchEvent("pointerdown", { pointerType: "touch" });
    await expect(tooltip).toHaveText(title);
    await titleLink.dispatchEvent("pointerup", { pointerType: "touch" });
    await expect(tooltip).toHaveCount(0);

    const prefix = heading === "Pages" ? "/about-nextpress" : "";
    const expectedPath = `${prefix}/${heading.toLowerCase()}-${slug}`;
    const path = row.getByText(expectedPath, { exact: true });
    await path.focus();
    await expect(tooltip).toHaveText(expectedPath);
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await saveEvidence(page, `${heading.toLowerCase()}-768-light`);

    if (heading === "Pages") {
      const systems = table.getByRole("row").filter({ hasText: "System page" });
      await expect(systems).toHaveCount(2);

      for (const systemTitle of ["Home", "Posts"]) {
        const actions = systems.getByRole("group", {
          name: `Actions for ${systemTitle}`,
        });
        await expect(
          actions.getByRole("button", { name: "Delete", exact: true }),
        ).toBeDisabled();
      }
    }

    for (const width of widths) {
      await page.setViewportSize({ width, height: 1024 });
      await verifyGeometry(titleLink);
      await verifyPageHeader(page, `Create ${heading.slice(0, -1)}`);

      if (width === 390 || width === 1440) {
        await saveEvidence(page, `${heading.toLowerCase()}-${width}-light`);
      }

      const collapse = page.getByRole("button", {
        name: "Collapse",
        exact: true,
      });
      const expand = page.getByRole("button", { name: "Expand sidebar" });

      if (await collapse.isVisible()) {
        await collapse.click();
        await expect(expand).toBeVisible();
        await expect(
          page.locator(".admin-sidebar[data-collapsed='true']"),
        ).toBeVisible();
        await verifyGeometry(titleLink);
        await verifyPageHeader(page, `Create ${heading.slice(0, -1)}`);
        await expand.click();
        await expect(collapse).toBeVisible();
      }
    }

    await page.getByRole("button", { name: /^Theme:/ }).click();
    await page
      .getByRole("menuitemradio", { name: "Dark", exact: true })
      .click();
    await page.getByRole("button", { name: "Admin language: English" }).click();
    await page.getByRole("menuitemradio", { name: "Magyar" }).click();

    for (const width of widths) {
      await page.setViewportSize({ width, height: 1024 });
      await verifyGeometry(titleLink);
      // Hungarian button labels differ, so the header primary is located by position.
      await verifyPageHeader(page);
    }

    await page.setViewportSize({ width: 768, height: 1024 });
    await saveEvidence(page, `${heading.toLowerCase()}-768-hu-dark`);
    await page.getByRole("button", { name: "Admin nyelve: Magyar" }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await page.getByRole("button", { name: /^Theme:/ }).click();
    await page
      .getByRole("menuitemradio", { name: "Light", exact: true })
      .click();
  }

  for (const path of [
    "/admin/users",
    "/admin/taxonomy",
    "/admin/media",
    "/admin/settings",
    "/admin/settings/menus",
  ]) {
    for (const width of [390, 600, 768, 820, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1024 });
      await page.goto(path);
      await expect(
        page.locator(".admin-header-actions-slot .admin-action-controls"),
      ).toBeVisible();
      await verifyPageHeader(page);

      if ([390, 768, 820, 1440].includes(width)) {
        await saveEvidence(page, `header${path.replace(/\//g, "-")}-${width}`);
      }
    }
  }

  // Users keeps its count and Add button in the global header row at tablet widths, checked after the list has loaded.
  for (const width of [768, 820]) {
    await page.setViewportSize({ width, height: 1024 });
    await page.goto("/admin/users");
    await expect(page.locator(".admin-list-toolbar")).toBeVisible();
    await expect(page.locator(".admin-header-actions-slot")).toContainText(
      /\d/,
    );

    const actions = page.locator(
      ".admin-header-actions-slot .admin-action-controls",
    );

    const title = await page.locator(".admin-page-title").boundingBox();
    const actionsBox = await actions.boundingBox();

    expect(actionsBox!.y).toBeLessThan(title!.y);
  }

  // Keyboard order: header actions come before the list toolbar and accept focus.
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto("/admin/users");
  await expect(page.locator(".admin-list-toolbar")).toBeVisible();
  const actionsPrecedeToolbar = await page.evaluate(() => {
    const actions = document.querySelector(".admin-header-actions-slot");
    const toolbar = document.querySelector(".admin-list-toolbar");

    return Boolean(
      actions &&
      toolbar &&
      actions.compareDocumentPosition(toolbar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  expect(actionsPrecedeToolbar).toBe(true);
  const addUser = page
    .locator(".admin-header-actions-slot")
    .getByRole("button", { name: /Add user|Felhasználó/ });
  await addUser.focus();
  await expect(addUser).toBeFocused();
});
