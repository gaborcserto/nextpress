import { expect, test } from "@playwright/test";

import { expectSegmentedControlReady } from "./admin-design-support";
import { adminPassword, currentAdminEmail } from "./admin-session";

// Taxonomy switches Tag and Category with a segmented filter in the list toolbar, not a tab strip with a content panel.
const screens = [
  { name: "Menus", path: "/admin/settings/menus", tabs: '[role="tablist"]' },
];

test("keeps Admin tab-to-panel spacing consistent", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);

  for (const screen of screens) {
    await page.goto(screen.path);
    const tabs = page.locator(screen.tabs);
    await expect(tabs).toBeVisible();

    if (screen.name === "Taxonomy") {
      await expect(
        page.getByRole("searchbox", { name: "Search" }),
      ).toBeVisible();
    }

    if (screen.name === "Settings") {
      await expect(
        page.getByRole("heading", { name: "Site information" }),
      ).toBeVisible();
    }

    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });

      const geometry = await tabs.evaluate((nav) => {
        const following =
          Array.from(nav.parentElement?.children ?? []).find((element) =>
            element.matches('[role="tabpanel"]:not([hidden])'),
          ) ?? nav.nextElementSibling;
        const parent = nav.parentElement;
        const panel =
          following?.querySelector('[role="tabpanel"]:not([hidden])') ??
          following;

        if (!panel || !parent) {
          throw new Error(
            "Expected tab navigation with a following content panel",
          );
        }

        return {
          distance:
            panel.getBoundingClientRect().top -
            nav.getBoundingClientRect().bottom,
          gap: getComputedStyle(parent).rowGap,
          tabsMargin: getComputedStyle(nav).marginBlockEnd,
          panelMargin: getComputedStyle(panel).marginBlockStart,
        };
      });

      expect(geometry, screen.name + " at " + width + "px").toEqual({
        distance: 24,
        gap: "24px",
        tabsMargin: "0px",
        panelMargin: "0px",
      });
    }
  }

  await page.goto("/admin/media");
  const fileTypes = page.getByRole("group", { name: "File type" });

  // Server markup ignores clicks until React attaches the segment handlers, so wait for hydration first.
  await expectSegmentedControlReady(fileTypes);

  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await fileTypes
      .getByRole("button", { name: "Documents", exact: true })
      .click();
    await expect(
      fileTypes.getByRole("button", { name: "Documents", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const search = page.getByRole("textbox", { name: "Search documents" });
    await expect(search).toBeVisible();
    const bounds = await fileTypes.evaluate((group) => {
      const toolbar = group.closest("form");

      if (!toolbar) {
        throw new Error("Missing file type toolbar");
      }

      const outer = toolbar.getBoundingClientRect();
      const inner = group.getBoundingClientRect();

      return {
        left: inner.left - outer.left,
        right: outer.right - inner.right,
        height: inner.height,
      };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeGreaterThanOrEqual(0);
    expect(bounds.height).toBeGreaterThanOrEqual(40);

    for (const button of await fileTypes.getByRole("button").all()) {
      const target = await button.boundingBox();

      if (!target) {
        throw new Error("Expected file type control to be rendered");
      }

      expect(target.width).toBeGreaterThanOrEqual(24);
      expect(target.height).toBeGreaterThanOrEqual(24);
    }

    await fileTypes.getByRole("button", { name: "All", exact: true }).click();
    await expect(
      fileTypes.getByRole("button", { name: "All", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
});
