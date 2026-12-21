import { expect, test, type Page } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

async function signIn(page: Page) {
  const response = await page.request.post("/api/auth/sign-in/email", {
    headers: { origin: "http://localhost:49201" },
    data: {
      email: currentAdminEmail(),
      password: adminPassword,
    },
  });

  expect(response.status()).toBe(200);
}

test("Admin shared styles render at desktop and mobile widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Content", exact: true }),
  ).toBeVisible();

  await expect(page.locator('[class*="__metrics"] li')).toHaveCount(4);
  const desktopDashboard = await page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('[class*="__metrics"]');
    const card = document.querySelector<HTMLElement>(
      '[class*="__metric"] a, a[class*="__metric"]',
    );

    if (!grid || !card) {
      throw new Error("Dashboard statistics did not render");
    }

    const cardStyle = getComputedStyle(card);

    return {
      columns: new Set(
        Array.from(grid.children, (item) => item.getBoundingClientRect().left),
      ).size,
      background: cardStyle.backgroundColor,
      radius: cardStyle.borderTopLeftRadius,
      padding: cardStyle.padding,
    };
  });

  expect(desktopDashboard.columns).toBe(4);
  expect(desktopDashboard.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(desktopDashboard.radius).not.toBe("0px");
  expect(desktopDashboard.padding).not.toBe("0px");

  const semanticStyles = await page.evaluate(() => {
    const statuses = ["PUBLISHED", "DRAFT", "SCHEDULED"].map((status) => {
      const badge = document.createElement("span");
      badge.className = "admin-badge";
      badge.dataset.publicationState = status;
      document.body.append(badge);

      return getComputedStyle(badge).backgroundColor;
    });
    const systemBadge = document.createElement("span");
    systemBadge.className = "admin-badge admin-badge-info";
    document.body.append(systemBadge);

    return { statuses, system: getComputedStyle(systemBadge).backgroundColor };
  });

  expect(new Set(semanticStyles.statuses).size).toBe(3);
  expect(semanticStyles.statuses).not.toContain(semanticStyles.system);

  await page.goto("/admin/settings/menus");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();
  await page.locator("#menu-add-item").click();
  await expect(save).toBeEnabled();
  const idleWidth = await save.evaluate(
    (button) => button.getBoundingClientRect().width,
  );

  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/admin/navigation", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();

      return;
    }

    await pending;
    await route.fulfill({ status: 409, json: { error: "Disposable check" } });
  });

  try {
    await save.click();
    await expect(save).toHaveAttribute("aria-busy", "true");
    await expect(save).toBeDisabled();
    await expect(save.locator(".admin-spinner")).toBeVisible();
    expect(
      await save.evaluate((button) => button.getBoundingClientRect().width),
    ).toBe(idleWidth);
  } finally {
    release();
  }

  await expect(save).toBeEnabled();
  await page.unroute("**/api/admin/navigation");
  await page.goto("/admin/posts");
  const desktopToolbar = page.locator(".admin-list-toolbar");
  const search = page.getByRole("searchbox", { name: "Search" });
  await expect(desktopToolbar).toBeVisible();
  expect(
    await search.evaluate((input) => input.getBoundingClientRect().width),
  ).toBeGreaterThanOrEqual(240);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  const mobileColumns = await page
    .locator('[class*="__metrics"]')
    .evaluate(
      (grid) =>
        new Set(
          Array.from(
            grid.children,
            (item) => item.getBoundingClientRect().left,
          ),
        ).size,
    );
  expect(mobileColumns).toBe(2);

  await page.goto("/admin/posts");
  const mobileToolbar = page.locator(".admin-list-toolbar");
  await expect(mobileToolbar).toBeVisible();
  expect(
    await mobileToolbar.evaluate(
      (form) => getComputedStyle(form).gridTemplateColumns.split(" ").length,
    ),
  ).toBe(1);
  const mobileSort = page.getByRole("group", { name: "Sort by" });
  await expect(mobileSort).toBeVisible();
  const sortGeometry = await mobileSort.evaluate((container) => {
    const select = container.querySelector(".select");
    const button = container.querySelector("button");

    if (!select || !button) {
      throw new Error("Mobile sort controls did not render");
    }

    return {
      selectTop: select.getBoundingClientRect().top,
      buttonTop: button.getBoundingClientRect().top,
      buttonLeft: button.getBoundingClientRect().left,
    };
  });
  expect(
    Math.abs(sortGeometry.selectTop - sortGeometry.buttonTop),
  ).toBeLessThan(2);
  expect(sortGeometry.buttonLeft).toBeGreaterThan(250);
});
