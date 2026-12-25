import { expect, type Page } from "@playwright/test";
import path from "node:path";

/** Runs axe-core in the page and fails with the violations; shared by accessibility and page-state specs. */
export async function expectNoAxeViolations(page: Page, name: string) {
  await page.addScriptTag({
    path: path.resolve("node_modules/axe-core/axe.min.js"),
  });

  const violations = await page.evaluate(async () => {
    const results = await window.axe.run();

    return results.violations.map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      nodes: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    }));
  });

  expect(violations, `${name}: ${JSON.stringify(violations)}`).toEqual([]);
}
