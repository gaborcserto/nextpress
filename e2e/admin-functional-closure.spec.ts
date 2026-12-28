import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { expect, test } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

const publicOrigin = "http://localhost:49200";
const headers = { origin: "http://localhost:49201" };

test.beforeEach(async ({ page }) => {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/);
});

test("Slate formatting is visible in both themes and survives publication", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const created = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      status: "PUBLISHED",
      title: "Formatting fixture",
      slug: "formatting-fixture",
      tagIds: [],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = ContentRecordSchema.parse(await created.json());

  await page.goto(`/admin/pages/${id}`);
  const editor = page.locator('[contenteditable="true"]').last();
  await editor.click();
  await page.keyboard.insertText("Styled text");
  await editor
    .getByText("Styled text", { exact: true })
    .click({ clickCount: 3 });
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.getByRole("button", { name: "Italic", exact: true }).click();
  // Underline and strikethrough live in the overflow "More formatting" menu.
  await page
    .getByRole("button", { name: "More formatting", exact: true })
    .click();
  await page
    .getByRole("menuitemcheckbox", { name: "Underline", exact: true })
    .click();
  await editor
    .getByText("Styled text", { exact: true })
    .click({ clickCount: 3 });
  await page
    .getByRole("button", { name: "More formatting", exact: true })
    .click();
  await page
    .getByRole("menuitemcheckbox", { name: "Strikethrough", exact: true })
    .click();
  await page.getByRole("button", { name: "Inline code", exact: true }).click();

  const styled = (tag: string) =>
    editor.locator(tag).filter({ hasText: "Styled text" });
  const marked = styled("strong");
  await expect(marked).toHaveText("Styled text");
  await expect(marked).toHaveCSS("font-weight", "700");
  await expect(styled("em")).toHaveCSS("font-style", "italic");
  await expect(styled("u")).toHaveCSS("text-decoration-line", "underline");
  await expect(styled("s")).toHaveCSS("text-decoration-line", "line-through");
  await expect(styled("code")).toHaveText("Styled text");

  await page.getByRole("button", { name: "Quote", exact: true }).click();
  await expect(editor.locator("blockquote")).toHaveCSS(
    "border-inline-start-width",
    "4px",
  );
  await page
    .getByRole("button", { name: "Bulleted list", exact: true })
    .click();
  await expect(editor.locator("ul")).toHaveCSS("list-style-type", "disc");
  await expect(editor.locator("ul > li")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Text style", exact: true })
    .selectOption("heading-2");
  await page
    .getByRole("button", { name: "More formatting", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Align center", exact: true })
    .click();
  await expect(editor.locator("h2")).toHaveText("Styled text");
  await expect(editor.locator("h2")).toHaveCSS("text-align", "center");
  await expect(editor.locator("ul")).toHaveCount(0);
  expect(
    await editor.locator("h2").evaluate((heading) => {
      const size = Number.parseFloat(getComputedStyle(heading).fontSize);
      const body = heading.closest('[contenteditable="true"]');

      return (
        body !== null &&
        size > Number.parseFloat(getComputedStyle(body).fontSize)
      );
    }),
  ).toBe(true);

  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(marked).toHaveCSS("font-weight", "700");
  const save = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/pages/${id}`) &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await save).status()).toBe(200);
  await page.reload();
  await expect(editor.locator("h2 strong")).toHaveText("Styled text");
  await page.goto(`${publicOrigin}/pages/formatting-fixture`);
  await expect(page.locator("article h2 strong")).toHaveText("Styled text");
  await expect(page.locator("article h2 em")).toHaveText("Styled text");
  await expect(page.locator("article h2 s u code")).toHaveText("Styled text");
  await expect(page.locator("article h2")).toHaveCSS("text-align", "center");
});

test("a signed-in user can save their display name and reload it", async ({
  page,
}) => {
  await page.goto("/admin/profile");
  const name = page.getByRole("textbox", { name: "Display name" });
  await name.fill("   ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Enter a display name.",
  );
  await name.fill("Disposable profile name");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: "Changes saved." }),
  ).toHaveText("Changes saved.");
  await page.getByRole("button", { name: "Open user menu" }).click();
  await expect(page.getByRole("menu", { name: "User menu" })).toContainText(
    "Disposable profile name",
  );
  await page.reload();
  await expect(name).toHaveValue("Disposable profile name");
});

test("Settings persist the template accent across published pages and preview", async ({
  page,
}) => {
  const created = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      status: "PUBLISHED",
      title: "Appearance fixture",
      slug: "appearance-fixture",
      tagIds: [],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = ContentRecordSchema.parse(await created.json());

  await page.goto("/admin/settings");
  const siteName = page.getByRole("textbox", { name: "Site name" });
  await siteName.fill("Appearance testing publication");
  const saveSettings = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/settings") &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await saveSettings).status()).toBe(200);

  const template = page.getByRole("combobox", { name: "Website template" });
  const accents = page.getByRole("group", { name: "Accent colour" });
  await template.selectOption("minimal");
  await expect(template).toHaveValue("minimal");
  await expect(accents.getByRole("radio")).toHaveCount(4);

  for (const accent of ["Teal", "Plum", "Burnt orange"]) {
    await accents.getByRole("radio", { name: accent, exact: true }).check();
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Settings saved." }),
    ).toBeVisible();
    await page.reload();
    await expect(
      accents.getByRole("radio", { name: accent, exact: true }),
    ).toBeChecked();
    await expect(siteName).toHaveValue("Appearance testing publication");

    const published = await page.context().newPage();
    await published.goto(`${publicOrigin}/pages/appearance-fixture`);
    await expect(published.locator("html")).toHaveAttribute(
      "data-website-template",
      "minimal",
    );

    await page.goto(`/admin/pages/${id}`);
    await page
      .getByRole("button", { name: "Live Preview", exact: true })
      .click();
    const preview = page.frameLocator(
      'iframe[title="Public frontend preview"]',
    );
    await expect(preview.locator("html")).toHaveAttribute(
      "data-website-template",
      "minimal",
    );
    const previewHeading = preview.getByRole("heading", {
      name: "Appearance fixture",
      level: 1,
    });
    const publishedHeading = published.getByRole("heading", {
      name: "Appearance fixture",
      level: 1,
    });
    await expect(previewHeading).toHaveCSS(
      "font-family",
      await publishedHeading.evaluate(
        (node) => getComputedStyle(node).fontFamily,
      ),
    );
    await published.close();
    await page.goto("/admin/settings#settings-appearance");
  }
});
