import { expect, test } from "@playwright/test";

import {
  adminDesignMedia,
  expectNoPageOverflow,
  screenshot,
  selectTheme,
  signIn,
  widths,
  withPageFixture,
} from "./admin-design-support";

test("tag dialog keeps focus at 320px and confirms row deletion", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  await selectTheme(page, "Light");
  await page.goto("/admin/taxonomy");
  await page.setViewportSize({ width: 320, height: 300 });
  const createTag = page.getByRole("button", {
    name: "Create tag",
    exact: true,
  });
  await createTag.press("Enter");
  const tagDialog = page.getByRole("dialog", { name: "Create tag" });
  await expect(tagDialog.getByLabel("Name")).toBeFocused();
  await tagDialog.getByLabel("Name").fill("Browser verification tag");
  await expect(tagDialog.getByLabel("Slug")).toHaveValue(
    "browser-verification-tag",
  );
  await expectNoPageOverflow(page);
  await screenshot(page, "tag-dialog-light-320");
  await page.keyboard.press("Escape");
  await expect(tagDialog).toBeHidden();
  await expect(createTag).toBeFocused();
  await createTag.press("Enter");
  await tagDialog.getByLabel("Name").fill("Browser verification tag");
  await tagDialog.getByRole("button", { name: "Create tag" }).click();
  await expect(tagDialog).toBeHidden();
  await expect(createTag).toBeFocused();
  // Row actions are inline buttons inside a labelled group.
  const deleteTag = page
    .getByRole("group", { name: "Actions for Browser verification tag" })
    .getByRole("button", { name: "Delete", exact: true });
  await deleteTag.click();
  const deleteTagDialog = page.getByRole("dialog", { name: "Delete tag?" });
  await expect(deleteTagDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(deleteTag).toBeFocused();
  await deleteTag.click();
  const deletion = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.startsWith("/api/admin/tags/") &&
      response.request().method() === "DELETE",
    { timeout: 25_000 },
  );
  await deleteTagDialog
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  expect((await deletion).ok()).toBe(true);
  await expect(deleteTag).toHaveCount(0);
});

test("create-user dialog restores focus after Escape on mobile", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/admin/users");
  const addUser = page.getByRole("button", { name: "Add user" });
  await addUser.press("Enter");
  const createUser = page.getByRole("dialog", { name: "Create user" });
  await expect(createUser.getByLabel("Email")).toBeFocused();
  await screenshot(page, "create-user-mobile-390");
  await page.keyboard.press("Escape");
  await expect(createUser).toBeHidden();
  await expect(addUser).toBeFocused();
});

test("working revisions keep the title visible across themes and widths", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await withPageFixture(page, async ({ record, title: fixtureTitle }) => {
    await page.goto(`/admin/pages/${record.id}`);
    const revisionsLink = page.getByRole("link", { name: "Working revisions" });
    await expect(revisionsLink).toBeVisible({ timeout: 25_000 });
    await revisionsLink.click();
    await expect(page).toHaveURL(/\/revisions$/);
    await expect(
      page.getByRole("radio", { name: `Select revision 0: ${fixtureTitle}` }),
    ).toBeChecked();
    await selectTheme(page, "Light");
    await page.setViewportSize({ width: 1280, height: 900 });
    await screenshot(page, "revisions-initial-light-1280");
    await expect(
      page.getByText(fixtureTitle, { exact: true }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Save working revision" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Working revision saved." }),
    ).toBeVisible();

    for (const mode of ["Light", "Dark"] as const) {
      await selectTheme(page, mode);

      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoPageOverflow(page);
      }

      await page.setViewportSize({
        width: mode === "Light" ? 1440 : 390,
        height: 900,
      });
      await screenshot(page, `revisions-${mode.toLowerCase()}`);
    }

    await page.setViewportSize({ width: 320, height: 740 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expectNoPageOverflow(page);
    await page.evaluate(() =>
      document.documentElement.style.removeProperty("font-size"),
    );
  });
});

test("pages list fits at 320px and delete confirmation restores focus", async ({
  page,
}) => {
  await page.emulateMedia(adminDesignMedia);
  await page.goto("/auth/sign-in");
  await signIn(page);

  await withPageFixture(
    page,
    async ({ slug: fixtureSlug, title: fixtureTitle }) => {
      await selectTheme(page, "Light");
      await page.setViewportSize({ width: 320, height: 360 });
      await page.goto("/admin/pages");
      const search = page.getByRole("searchbox", { name: "Search" });
      await search.fill(fixtureSlug);
      await search.press("Enter");
      const table = page.getByRole("table", { name: "Pages" });
      await expect(
        table.getByRole("link", { name: fixtureTitle, exact: true }),
      ).toBeVisible();
      expect(
        await table.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(1);
      await expectNoPageOverflow(page);
      await page
        .getByRole("combobox", { name: "Status", exact: true })
        .selectOption("PUBLISHED");
      await expect(table.getByText("No items found.")).toBeVisible();
      await page
        .getByRole("combobox", { name: "Status", exact: true })
        .selectOption("DRAFT");
      await expect(
        table.getByRole("link", { name: fixtureTitle, exact: true }),
      ).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      const topbar = page.locator(".admin-topbar");
      await expect(topbar).toHaveAttribute("data-scrolled", "false");
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(topbar).toHaveAttribute("data-scrolled", "true");
      await screenshot(page, "pages-scrolled-light-320");
      await page.setViewportSize({ width: 1280, height: 800 });
      const deleteAction = page
        .getByRole("group", { name: `Actions for ${fixtureTitle}` })
        .getByRole("button", { name: "Delete", exact: true });
      await deleteAction.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Delete item?" });
      const cancel = dialog.getByRole("button", { name: "Cancel" });
      await expect(cancel).toBeFocused();
      await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
      await page.keyboard.press("Tab");
      await expect(
        dialog.getByRole("button", { name: "Delete", exact: true }),
      ).toBeFocused();
      await screenshot(page, "confirmation-1280");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(deleteAction).toBeFocused();
    },
  );
});
