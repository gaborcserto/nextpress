import { describe, expect, it } from "vitest";

import {
  adminOrigin,
  browserExpect,
  db,
  startApp,
  browserForRehearsal,
  seed,
  signIn,
  configureBrowserPage,
  observePreviewSnapshots,
} from "./private-draft-rehearsal-fixtures";

export function registerRecovery() {
  describe("Private draft browser autosave and recovery", () => {
    it.each(["PAGE", "POST"] as const)(
      "recovers and restores the %s private draft",
      async (kind) => {
        await startApp("admin", 49311);
        await startApp("web", 49310);
        const browser = await browserForRehearsal();
        const context = await browser.newContext();

        try {
          const page = await context.newPage();
          configureBrowserPage(page);
          await observePreviewSnapshots(page);
          const rememberedEmail = "remembered@example.invalid";
          await signIn(page, rememberedEmail);

          await page.setViewportSize(
            kind === "PAGE"
              ? { width: 1280, height: 800 }
              : { width: 390, height: 844 },
          );
          const source = await seed(kind);

          const legacy = await db.pageRevision.create({
            data: {
              pageId: source.id,
              title: `Legacy browser ${kind}`,
              slug: source.slug,
              content: source.content,
              layout: source.layout,
              workingVersion: 1,
              status: "DRAFT",
            },
          });

          await page.goto(
            `${adminOrigin}/admin/${kind === "PAGE" ? "pages" : "posts"}/${source.id}`,
            { waitUntil: "commit" },
          );
          await page
            .getByRole("region", { name: "Private draft" })
            .waitFor({ state: "visible" });
          await browserExpect(
            page.getByLabel("Status", { exact: true }),
          ).toBeDisabled();
          const initialWorkingRevisions = await db.nPWorkingRevision.count({
            where: { pageId: source.id },
          });
          expect(initialWorkingRevisions).toBe(0);
          await page
            .getByLabel("Title", { exact: true })
            .fill(`Browser private ${kind}`);
          await browserExpect(
            page.getByText(
              `Private draft saved · revision ${initialWorkingRevisions + 1}`,
              { exact: true },
            ),
          ).toBeVisible();
          await page.reload();
          const recovery = page.getByRole("region", {
            name: "Recover private draft",
          });
          await browserExpect(recovery.locator("time")).toBeVisible();
          await recovery
            .getByRole("button", { name: "Recover private draft" })
            .click();
          await browserExpect(
            page.getByLabel("Title", { exact: true }),
          ).toHaveValue(`Browser private ${kind}`);
          await page.reload();
          await recovery
            .getByRole("button", { name: "Discard recovery draft" })
            .click();
          await browserExpect(page.getByRole("dialog")).toContainText(
            "immutable historical storage",
          );
          await page
            .getByRole("dialog")
            .getByRole("button", {
              name: "Discard recovery draft",
              exact: true,
            })
            .click();
          await browserExpect(
            page.getByLabel("Title", { exact: true }),
          ).toHaveValue("Public original");
          expect(
            await db.page.findUnique({ where: { id: source.id } }),
          ).toEqual(source);
          expect(
            await db.nPWorkingRevision.count({ where: { pageId: source.id } }),
          ).toBe(2);
          await page
            .getByText("Draft recovery and history", { exact: true })
            .click();
          await page
            .getByLabel("Private revision history (latest 100 at load)")
            .selectOption("1");
          await page
            .getByRole("button", { name: "Restore to Draft", exact: true })
            .click();
          await browserExpect(page.getByRole("dialog")).toContainText(
            "Public content and publication dates are unchanged",
          );
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(
            page.getByLabel("Title", { exact: true }),
          ).toHaveValue(`Browser private ${kind}`);
          expect(
            await db.page.findUnique({ where: { id: source.id } }),
          ).toEqual(source);
          expect(
            await db.nPWorkingRevision.count({ where: { pageId: source.id } }),
          ).toBe(3);
          await page
            .getByText("Draft recovery and history", { exact: true })
            .click();
          await page
            .getByLabel("Supported legacy history (from latest 100 at load)")
            .selectOption(legacy.id);
          await page
            .getByRole("button", {
              name: "Restore Legacy to Draft",
              exact: true,
            })
            .click();
          await browserExpect(page.getByRole("dialog")).toContainText(
            "legacy history did not record them",
          );
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(
            page.getByLabel("Title", { exact: true }),
          ).toHaveValue(legacy.title);
          expect(
            await db.page.findUnique({ where: { id: source.id } }),
          ).toEqual(source);
          expect(
            await db.pageRevision.findUnique({ where: { id: legacy.id } }),
          ).toEqual(legacy);
          expect(
            await db.nPWorkingRevision.count({ where: { pageId: source.id } }),
          ).toBe(4);
        } finally {
          await context.close();
        }
      },
      180000,
    );
  });
}
