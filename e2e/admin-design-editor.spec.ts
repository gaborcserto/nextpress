import { expect, test } from "@playwright/test";

import {
  adminDesignMedia,
  expectNoPageOverflow,
  screenshot,
  selectTheme,
  signIn,
  widths,
} from "./admin-design-support";

for (const segment of ["posts", "pages"] as const) {
  test.describe(`${segment} editor layout`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia(adminDesignMedia);
      await page.goto("/auth/sign-in");
      await signIn(page);
      await page.goto(`/admin/${segment}/new`);
      await expect(
        page.getByRole("heading", { name: "Document details" }),
      ).toBeVisible();
      await page.setViewportSize({ width: 1440, height: 1000 });
      await selectTheme(page, "Light");
    });

    test("keeps the writing canvas, sidebar and publication controls aligned", async ({
      page,
    }) => {
      await expectNoPageOverflow(page);
      const writingCanvas = page.locator(
        '[data-slate-editor="true"][aria-label="Content"]',
      );
      await expect(writingCanvas).toBeVisible();
      const canvasBounds = await writingCanvas.boundingBox();

      const primaryBounds = await page
        .locator(".admin-writing-primary")
        .boundingBox();

      const sidebarBounds = await page
        .locator(".admin-writing-layout > aside")
        .boundingBox();
      expect(canvasBounds?.height).toBeGreaterThanOrEqual(240);
      expect(primaryBounds?.width).toBeGreaterThan(sidebarBounds?.width ?? 0);
      const controlStyles = await page.evaluate(() => {
        const status = document.querySelector<HTMLElement>(
          'select[id$="-status"]',
        );
        const date = document.querySelector<HTMLElement>(
          'input[aria-label="Publish date and Publish time"]',
        );
        const tags = document.querySelector<HTMLElement>(
          ".admin-writing-layout aside .admin-multivalue-control",
        );

        if (!status || !date || !tags) {
          throw new Error("Expected shared publication and tags controls");
        }

        return [status, date, tags].map((control) => ({
          height: control.getBoundingClientRect().height,
          border: getComputedStyle(control).borderTopColor,
        }));
      });
      expect(new Set(controlStyles.map(({ height }) => height)).size).toBe(1);
      expect(new Set(controlStyles.map(({ border }) => border)).size).toBe(1);
      await screenshot(page, `new-${segment}-light-1440`);
    });

    test("opens the publication picker in light and dark themes and returns focus", async ({
      page,
    }) => {
      const calendarTrigger = page.getByRole("button", {
        name: "Open calendar",
      });
      await calendarTrigger.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(calendarTrigger).toHaveAttribute("aria-expanded", "true");
      await calendarTrigger.click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(calendarTrigger).toHaveAttribute("aria-expanded", "false");
      await calendarTrigger.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(calendarTrigger).toHaveAttribute("aria-expanded", "true");
      await screenshot(page, `publication-picker-${segment}-light-1440`);
      await page.keyboard.press("Escape");
      await expect(calendarTrigger).toBeFocused();
      await page.setViewportSize({ width: 390, height: 800 });
      await selectTheme(page, "Dark");
      await expectNoPageOverflow(page);
      await screenshot(page, `new-${segment}-dark-390`);
      await calendarTrigger.click();
      const mobilePicker = page.getByRole("dialog");
      await expect(mobilePicker).toBeVisible();
      const mobilePickerBounds = await mobilePicker.boundingBox();
      expect(mobilePickerBounds?.x).toBeGreaterThanOrEqual(0);
      expect(
        (mobilePickerBounds?.x ?? 0) + (mobilePickerBounds?.width ?? 0),
      ).toBeLessThanOrEqual(390);
      await expectNoPageOverflow(page);
      await screenshot(page, `publication-picker-${segment}-dark-390`);
      await page.keyboard.press("Escape");
      await expect(calendarTrigger).toBeFocused();
    });

    test("reflows the writing layout and sticky header in both themes", async ({
      page,
    }) => {
      const writingCanvas = page.locator(
        '[data-slate-editor="true"][aria-label="Content"]',
      );

      for (const mode of ["Light", "Dark"] as const) {
        await selectTheme(page, mode);

        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await expectNoPageOverflow(page);

          if (width === 1440) {
            const topbar = page.getByRole("banner");
            await page.evaluate(() =>
              window.scrollTo({ top: 0, behavior: "instant" }),
            );
            await expect(topbar).toHaveAttribute("data-scrolled", "false");
            await expect(topbar).toHaveCSS("box-shadow", "none");
            await page.evaluate(() =>
              window.scrollTo({ top: 400, behavior: "instant" }),
            );
            await expect(topbar).toHaveAttribute("data-scrolled", "true");
            await expect
              .poll(() =>
                topbar.evaluate(
                  (element) => getComputedStyle(element).boxShadow,
                ),
              )
              .not.toBe("none");
            await page.evaluate(() =>
              window.scrollTo({ top: 0, behavior: "instant" }),
            );
          }
        }
      }

      await page.setViewportSize({ width: 1440, height: 800 });
      const topbar = page.getByRole("banner");
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await expect(topbar).toHaveAttribute("data-scrolled", "false");
      await expect(topbar).toHaveCSS("box-shadow", "none");
      await expect(topbar).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

      await page.evaluate(() =>
        window.scrollTo({ top: 400, behavior: "instant" }),
      );
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
      await expect(topbar).toHaveCSS("position", "sticky");
      await expect
        .poll(() =>
          topbar.evaluate((element) => getComputedStyle(element).boxShadow),
        )
        .not.toBe("none");
      await expect
        .poll(() =>
          topbar.evaluate(
            (element) => getComputedStyle(element).backdropFilter,
          ),
        )
        .toContain("blur");
      const stickyInset = await topbar.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).top),
      );
      expect((await topbar.boundingBox())?.y).toBeCloseTo(stickyInset, 0);
      await expect(
        topbar.getByRole("button", { name: "Create", exact: true }),
      ).toBeInViewport();
      await screenshot(page, `scrolled-${segment}-dark-1440`);
      await page.setViewportSize({ width: 320, height: 740 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await expect(
        writingCanvas.locator("[data-slate-placeholder]"),
      ).toBeVisible();
      await expectNoPageOverflow(page);
      await page.evaluate(() =>
        document.documentElement.style.removeProperty("font-size"),
      );
    });
  });
}

test("adds and removes a tag using the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/auth/sign-in");
  await signIn(page);
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" ||
      /hydration|content security policy/i.test(message.text())
    ) {
      runtimeErrors.push(message.text());
    }
  });
  await page.route("**/api/tags?query=ne", (route) =>
    route.fulfill({
      json: [
        { id: "keyboard-news", name: "News", slug: "news" },
        { id: "keyboard-newsletter", name: "Newsletter", slug: "newsletter" },
      ],
    }),
  );
  await page.goto("/admin/posts/new");
  const search = page.getByRole("combobox", { name: "Tags", exact: true });

  await search.fill("ne");
  const option = page.getByRole("option", { name: "Newsletter", exact: true });
  await expect(option).toBeVisible();
  const suggestions = page.getByRole("listbox");

  const [fieldBounds, suggestionBounds] = await Promise.all([
    search.boundingBox(),
    suggestions.boundingBox(),
  ]);
  expect(suggestionBounds?.width ?? 0).toBeGreaterThanOrEqual(
    fieldBounds?.width ?? Infinity,
  );
  await search.press("ArrowDown");
  await search.press("ArrowDown");
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(search).toBeFocused();
  await screenshot(page, "post-tags-keyboard-light-390");
  await search.press("Enter");

  await expect(
    page.getByRole("button", { name: "Remove tag Newsletter" }),
  ).toBeVisible();
  await expect(search).toHaveAttribute("aria-expanded", "false");
  await search.press("Backspace");
  await expect(
    page.getByRole("button", { name: "Remove tag Newsletter" }),
  ).toHaveCount(0);
  await expect(search).toBeFocused();
  expect(runtimeErrors).toEqual([]);
});
