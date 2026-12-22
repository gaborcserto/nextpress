import { expect, test } from "@playwright/test";

import {
  adminDesignMedia,
  expectHeaderAligned,
  expectNoPageOverflow,
  expectThemeControlReady,
  screenshot,
  selectTheme,
  signIn,
  widths,
} from "./admin-design-support";

const screens = [
  ["", "Dashboard"],
  ["/posts", "Posts"],
  ["/pages", "Pages"],
  ["/users", "Users"],
  ["/taxonomy", "Taxonomy"],
  ["/settings", "Settings"],
  ["/profile", "Profile"],
];

test.describe("admin screens across themes and widths", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia(adminDesignMedia);
    await page.goto("/auth/sign-in");
    await signIn(page);
  });

  for (const [path, heading] of screens) {
    test.describe(`admin ${heading}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/admin${path}`);
      });

      test("shows the screen content, tables, sorting and controls", async ({
        page,
      }) => {
        await expect(
          page.getByRole("heading", {
            name: path === "" ? /^(Good|Welcome)/ : heading,
            exact: true,
            level: 1,
          }),
        ).toBeVisible();

        if (path === "") {
          await expect(
            page.getByRole("heading", { name: "Recently updated" }),
          ).toBeVisible();
          await expect(
            page.getByRole("link", { name: /^Posts \d+$/ }),
          ).toBeVisible();
          await expect(
            page.getByRole("link", { name: /^Pages \d+$/ }),
          ).toBeVisible();
        }

        if (["/posts", "/pages", "/users", "/taxonomy"].includes(path)) {
          await expect(page.getByRole("table")).toBeVisible();
        }

        if (["/posts", "/pages"].includes(path)) {
          await expect(
            page.getByRole("columnheader", { name: "Author", exact: true }),
          ).toBeVisible();
          await expect(
            page.locator(".admin-content-author").first(),
          ).toBeVisible();
        }

        if (["/posts", "/pages", "/taxonomy"].includes(path)) {
          const sort = path === "/taxonomy" ? "slug" : "title";
          const column = page.getByRole("columnheader", {
            name: path === "/taxonomy" ? "Slug" : "Title",
            exact: true,
          });
          await column.getByRole("button").click();
          await expect(page).toHaveURL(
            (url) =>
              url.searchParams.get("sort") === sort &&
              url.searchParams.get("direction") === "asc",
          );
          await expect(column).toHaveAttribute("aria-sort", "ascending");
        }

        if (path === "/users") {
          const created = page.getByRole("columnheader", { name: "Created" });
          const sortButton = created.getByRole("button");
          await expect(created).toHaveAttribute("aria-sort", "descending");
          await sortButton.press("Enter");
          await expect(sortButton).toBeFocused();
          await expect(sortButton).toHaveCSS("outline-style", "solid");
          await expect(created).toHaveAttribute("aria-sort", "ascending");
          await sortButton.press("Space");
          await expect(created).toHaveAttribute("aria-sort", "descending");
        }

        if (path === "/profile") {
          await expect(page.getByLabel("Display name")).toBeVisible();
        }

        if (path === "/settings") {
          await expect(page.getByRole("tablist")).toHaveCount(0);
          await expect(
            page.getByRole("heading", {
              name: "Website appearance",
              exact: true,
            }),
          ).toBeVisible();
          await expect(
            page.getByRole("combobox", { name: "Website template" }),
          ).toBeVisible({ timeout: 25_000 });
        }
      });

      test("reflows in light and dark themes at every width", async ({
        page,
      }) => {
        const root = page.locator("html");

        for (const preference of ["light", "dark"]) {
          await selectTheme(page, preference === "light" ? "Light" : "Dark");
          await expect(root).toHaveCSS("color-scheme", preference);

          for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate(
              () =>
                new Promise<void>((resolve) => {
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                  );
                }),
            );
            await expectNoPageOverflow(page);
            await expectHeaderAligned(page);

            if (width === 390 && ["/posts", "/pages"].includes(path)) {
              const author = page.locator(".admin-content-author").first();
              await expect(author).toBeVisible();
              await expect(author.locator(".admin-cell-label")).toHaveText(
                "Author",
              );
            }

            if (
              !path ||
              (width === 1440 && preference === "light") ||
              (width === 390 && preference === "dark")
            ) {
              await screenshot(
                page,
                `${heading.toLowerCase()}-${preference}-${width}`,
              );
            }
          }
        }

        if (path === "/settings") {
          await page
            .getByRole("heading", { name: "Website appearance", exact: true })
            .scrollIntoViewIfNeeded();
          await page.evaluate(() =>
            window.scrollTo(0, document.documentElement.scrollHeight),
          );
          const stickyInset = await page
            .locator(".admin-topbar")
            .evaluate((header) =>
              Number.parseFloat(getComputedStyle(header).top),
            );
          await expect
            .poll(() =>
              page
                .locator(".admin-topbar")
                .evaluate((header) => header.getBoundingClientRect().top),
            )
            .toBeCloseTo(stickyInset, 0);
          await screenshot(page, "appearance-dark-1920");
          await page.locator('[data-slot="oauth"] summary').first().click();
          const github = page.locator("summary").filter({ hasText: /github/i });
          await github.press("Enter");
          await expect(
            page.getByRole("textbox", { name: "github client ID" }),
          ).toBeVisible();
          await screenshot(page, "oauth-dark-1920");
        }
      });

      test("keeps 200% text at 320px without overflow", async ({ page }) => {
        await selectTheme(page, "Dark");
        await page.setViewportSize({ width: 320, height: 740 });
        await page.evaluate(
          () => (document.documentElement.style.fontSize = "200%"),
        );
        await expectNoPageOverflow(page);

        if (path === "") {
          const topbar = page.getByRole("banner");
          const currentCrumb = topbar
            .getByRole("navigation", { name: "Breadcrumb" })
            .getByText("Dashboard", { exact: true });

          const topbarPosition = await topbar.evaluate(
            (header) => getComputedStyle(header).position,
          );
          expect(["relative", "sticky"]).toContain(topbarPosition);

          if (topbarPosition === "relative") {
            await expect(topbar).toHaveAttribute("data-tall");
          }

          const visibleText = await currentCrumb.evaluate((crumb) => ({
            width: crumb.clientWidth,
            fullWidth: crumb.scrollWidth,
            height: crumb.clientHeight,
            fullHeight: crumb.scrollHeight,
          }));
          expect(visibleText.width).toBe(visibleText.fullWidth);
          expect(visibleText.height).toBe(visibleText.fullHeight);

          const quickActions = page
            .getByRole("main")
            .getByRole("group", { name: "Quick actions" });

          const overflowingActions = await quickActions
            .getByRole("link")
            .evaluateAll((links) =>
              links.flatMap((link) => {
                const labelRange = document.createRange();
                labelRange.selectNodeContents(link);

                const label = labelRange.getBoundingClientRect();
                const action = link.getBoundingClientRect();

                return label.top < action.top || label.bottom > action.bottom
                  ? [link.textContent]
                  : [];
              }),
            );
          expect(overflowingActions).toEqual([]);
          const overflowingStatistics = await page
            .getByRole("region", { name: "Content statistics" })
            .getByRole("article")
            .evaluateAll((cards) =>
              cards.flatMap((card) =>
                card.scrollHeight > card.clientHeight ||
                card.scrollWidth > card.clientWidth
                  ? [card.querySelector("h3")?.textContent]
                  : [],
              ),
            );
          expect(overflowingStatistics).toEqual([]);
          await screenshot(page, "dashboard-dark-320-text-200");
        }

        await page.evaluate(() =>
          document.documentElement.style.removeProperty("font-size"),
        );
      });
    });
  }

  test("admin language menu switches list headings and back at mobile width", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/posts");
    await expectThemeControlReady(page);
    await page.getByRole("button", { name: "Admin language: English" }).click();
    await page.getByRole("menuitemradio", { name: "Magyar" }).click();
    await expect(
      page.getByRole("columnheader", { name: "Szerző", exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(
      page.locator(".admin-content-author .admin-cell-label").first(),
    ).toHaveText("Szerző");
    await page.getByRole("button", { name: "Admin nyelve: Magyar" }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
  });
});
