import { randomUUID } from "node:crypto";
import { expect } from "vitest";

import {
  adminOrigin,
  browserExpect,
  authorId,
  db,
  startApp,
  browserForRehearsal,
  http,
  seed,
  withTemporaryAppearance,
  withoutExistingHomepage,
  signIn,
  configureBrowserPage,
  observePreviewSnapshots,
  captureBrowserErrors,
  browserDiagnostics,
} from "./private-draft-rehearsal-fixtures";

import type { FrameLocator, Page } from "@playwright/test";

type BrowserErrors = ReturnType<typeof captureBrowserErrors>;

export type PresetPreviewCase = {
  preset: "minimal" | "magazine";
  layout: "STANDARD" | "HOME" | "POSTS" | "GALLERY";
};

/** A saved draft previews in each website preset and layout; the preview never saves the typed title. */
export async function renderPresetPreview(input: PresetPreviewCase) {
  await startApp("admin", 49311);
  await startApp("web", 49310);
  const browser = await browserForRehearsal();
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    configureBrowserPage(page);
    await observePreviewSnapshots(page);
    const errors = captureBrowserErrors(page);
    await signIn(page);
    const previewSlug = `preview-draft-${randomUUID()}`;
    const previewPage = await db.page.create({
      data: {
        type: "PAGE",
        layout: "STANDARD",
        title: "Preview saved title",
        slug: previewSlug,
        content: "Preview editorial introduction",
        authorId,
        status: "DRAFT",
      },
    });

    if (input.layout === "POSTS") {
      await seed("POST");
    }

    const editorUrl = `${adminOrigin}/admin/pages/${previewPage.id}`;
    const frame = page.frameLocator('iframe[title="Public frontend preview"]');

    await withoutExistingHomepage(() =>
      withTemporaryAppearance(async () => {
        await openPresetEditor(page, input, editorUrl);
        const title = await chooseLayoutAndTitle(page, input);
        await expectPresetAttributes(frame, input, title);
        await expectPresetContent({ page, frame, input, title, errors });
        await finishMinimalPreview(page, frame, input.preset);
      }),
    );

    expect(
      (await http(`/api/public/pages/${previewSlug}`, "GET", undefined, ""))
        .status,
    ).toBe(404);
    expect(
      (await db.page.findUniqueOrThrow({ where: { id: previewPage.id } }))
        .title,
    ).toBe("Preview saved title");
  } finally {
    await context.close();
  }
}

async function openPresetEditor(
  page: Page,
  input: PresetPreviewCase,
  editorUrl: string,
) {
  const settings = { websiteTemplate: input.preset, postsPerPage: 1 };
  await db.siteSettings.upsert({
    where: { id: "default" },
    create: settings,
    update: settings,
  });
  await page.setViewportSize(
    input.preset === "minimal"
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
  );
  await page.goto(editorUrl);
  const recover = page.getByRole("button", {
    name: "Recover private draft",
  });
  await browserExpect(
    page.getByRole("region", {
      name: /Private draft|Recover private draft/i,
    }),
  ).toBeVisible();

  if (await recover.isVisible()) {
    await recover.click();
  }

  await page.getByRole("button", { name: "Live Preview", exact: true }).click();

  if (input.preset === "minimal") {
    await page.getByLabel("Preview language").selectOption("hu");
    await page.getByRole("button", { name: "Show editing" }).click();
  }
}

async function chooseLayoutAndTitle(page: Page, input: PresetPreviewCase) {
  const { preset, layout } = input;
  const layoutField = page.getByLabel("Page type", { exact: true });
  const titleField = page.getByLabel("Title", { exact: true });

  await browserExpect(layoutField).toBeEnabled();
  await browserExpect(
    layoutField.locator(`option[value="${layout}"]`),
    `${preset} preview: ${layout} should be selectable`,
  ).toBeEnabled();
  await layoutField.selectOption(layout);
  await browserExpect(layoutField).toHaveValue(layout);
  const title = `${preset} ${layout} editorial preview`;
  await titleField.fill(title);

  if (preset === "minimal") {
    await page.getByRole("button", { name: "Show preview" }).click();
  }

  return title;
}

async function expectPresetAttributes(
  frame: FrameLocator,
  input: PresetPreviewCase,
  title: string,
) {
  const { preset, layout } = input;

  await browserExpect(frame.locator("html")).toHaveAttribute(
    "data-website-template",
    preset,
  );
  await browserExpect(
    frame.locator("html"),
    `${preset} preview: received ${layout} snapshot`,
  ).toHaveAttribute("data-preview-layout", layout);
  await browserExpect(frame.locator("html")).toHaveAttribute(
    "data-preview-title",
    title,
  );
}

async function expectPresetContent(context: {
  page: Page;
  frame: FrameLocator;
  input: PresetPreviewCase;
  title: string;
  errors: BrowserErrors;
}) {
  const { page, frame, input, title, errors } = context;
  const { preset, layout } = input;

  if (layout === "HOME") {
    await browserExpect(
      frame.locator("[data-home]"),
      await browserDiagnostics(page, errors),
    ).toBeVisible();
    await browserExpect(
      frame.getByRole("heading", { name: title }),
    ).toHaveCount(0);
  } else {
    await browserExpect(
      frame.getByRole("heading", { name: title }),
    ).toBeVisible();
  }

  await browserExpect(
    frame.getByText("Preview editorial introduction"),
  ).toBeVisible();

  if (layout === "POSTS") {
    await browserExpect(frame.locator("[data-post-list]")).toBeVisible();
    await browserExpect(
      frame.locator("[data-post-list] a").first(),
    ).toBeVisible();
  }

  if (layout === "GALLERY") {
    await browserExpect(
      frame.getByText(preset === "minimal" ? /Ez a gal/ : /gallery is empty/i),
    ).toBeVisible();
  }
}

async function finishMinimalPreview(
  page: Page,
  frame: FrameLocator,
  preset: PresetPreviewCase["preset"],
) {
  if (preset !== "minimal") {
    return;
  }

  await browserExpect(frame.locator("html")).toHaveAttribute("lang", "hu");
  await page.getByRole("button", { name: "Show editing" }).click();
}
