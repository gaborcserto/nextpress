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
} from "./private-draft-rehearsal-fixtures";

export function registerBrowserPublication() {
  describe("Private draft browser publication controls", () => {
    it.each(["PAGE", "POST"] as const)(
      "publishes and schedules the %s private draft",
      async (kind) => {
        await startApp("admin", 49311);
        const browser = await browserForRehearsal();
        const context = await browser.newContext();

        try {
          const page = await context.newPage();
          configureBrowserPage(page);
          await signIn(page);
          await page.setViewportSize(
            kind === "PAGE"
              ? { width: 1280, height: 800 }
              : { width: 390, height: 844 },
          );
          const source = await seed(kind);
          const legacy = { title: `Legacy browser ${kind}` };
          await page.goto(
            `${adminOrigin}/admin/${kind === "PAGE" ? "pages" : "posts"}/${source.id}`,
          );
          await browserExpect(
            page.getByRole("region", { name: "Private draft" }),
          ).toBeVisible();
          await page.getByLabel("Title", { exact: true }).fill(legacy.title);
          await browserExpect(
            page.getByText("Private draft saved \u00b7 revision 1", {
              exact: true,
            }),
          ).toBeVisible();
          await page
            .getByRole("button", { name: "Publish Changes", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(
            page.getByText("Private content matches the public source"),
          ).toBeVisible();
          expect(
            (await db.page.findUniqueOrThrow({ where: { id: source.id } }))
              .title,
          ).toBe(legacy.title);
          await page.getByText("Schedule publication", { exact: true }).click();
          const scheduleDateTime = page
            .getByRole("region", { name: "Private draft" })
            .getByRole("textbox", {
              name: "Publish date and Publish time",
            });
          await scheduleDateTime.fill("2099-01-01 12:00");
          await scheduleDateTime.press("Enter");
          await page
            .getByRole("button", { name: "Schedule", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          const releaseSummary = page.locator("#private-release-summary");
          await browserExpect(releaseSummary).toContainText("PENDING");
          await browserExpect(
            page.getByRole("button", { name: "Publish Changes", exact: true }),
          ).toBeEnabled();
          await scheduleDateTime.fill("2099-01-02 12:00");
          await scheduleDateTime.press("Enter");
          await page
            .getByRole("button", { name: "Reschedule", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(releaseSummary).toContainText("PENDING");
          await browserExpect(releaseSummary.locator("time")).toHaveAttribute(
            "datetime",
            "2099-01-02T12:00:00.000Z",
          );
          await page
            .getByRole("button", { name: "Cancel Schedule", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(releaseSummary).toContainText("CANCELLED");
          await page
            .getByRole("button", { name: "Unpublish", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(
            page.getByRole("button", { name: "Publish", exact: true }),
          ).toBeEnabled();
          expect(
            (await db.page.findUniqueOrThrow({ where: { id: source.id } }))
              .status,
          ).toBe("DRAFT");
          await page
            .getByRole("button", { name: "Publish", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Confirm", exact: true })
            .click();
          await browserExpect(
            page.getByRole("button", { name: "Publish Changes", exact: true }),
          ).toBeEnabled();

          if (kind === "PAGE") {
            const staleTab = await context.newPage();
            configureBrowserPage(staleTab);
            await staleTab.goto(page.url(), { waitUntil: "domcontentloaded" });
            const staleTitle = staleTab.getByLabel("Title", { exact: true });
            await browserExpect(staleTitle).toHaveValue(legacy.title);

            const revisionsBeforeWinningTab = await db.nPWorkingRevision.count({
              where: { pageId: source.id },
            });

            const expectedWinningRevision = revisionsBeforeWinningTab + 1;
            await page.getByLabel("Title", { exact: true }).fill("Winning tab");
            await browserExpect(
              page.getByText(
                `Private draft saved · revision ${expectedWinningRevision}`,
                { exact: true },
              ),
            ).toBeVisible();
            expect(
              await db.nPWorkingRevision.count({
                where: { pageId: source.id },
              }),
            ).toBe(expectedWinningRevision);
            await staleTitle.fill("Stale tab local edit");
            await browserExpect(
              staleTab
                .getByRole("status")
                .filter({ hasText: "newer private draft" }),
            ).toBeVisible();
            await browserExpect(staleTitle).toHaveValue("Stale tab local edit");
            await staleTab
              .getByRole("button", { name: "Reload private draft" })
              .click();
            await staleTab
              .getByRole("dialog")
              .getByRole("button", { name: "Confirm", exact: true })
              .click();
            await staleTab
              .getByRole("button", { name: "Recover private draft" })
              .click();
            await browserExpect(staleTitle).toHaveValue("Winning tab");
            await staleTab.close();
          }
        } finally {
          await context.close();
        }
      },
      180000,
    );
  });
}
