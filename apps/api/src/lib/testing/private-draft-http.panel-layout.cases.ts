import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect as vitestExpect, it } from "vitest";

import {
  adminOrigin,
  withUserRole,
  browserExpect,
  browserForRehearsal,
  configureBrowserPage,
  seed,
  signIn,
  startApp,
} from "./private-draft-rehearsal-fixtures";

import type { Locator, Page } from "@playwright/test";

type Kind = "PAGE" | "POST" | "HOMEPAGE";

// Representative combinations: each editor in both themes and both languages, on the narrow desktop
// sidebar and on mobile, without crossing every option with every other.
const combinations: {
  name: string;
  kind: Kind;
  theme: "light" | "dark";
  locale: "en" | "hu";
  width: number;
}[] = [
  {
    name: "Page light EN 1280px",
    kind: "PAGE",
    theme: "light",
    locale: "en",
    width: 1280,
  },
  {
    name: "Page dark HU 1024px narrow sidebar",
    kind: "PAGE",
    theme: "dark",
    locale: "hu",
    width: 1024,
  },
  {
    name: "Post dark EN 390px mobile",
    kind: "POST",
    theme: "dark",
    locale: "en",
    width: 390,
  },
  {
    name: "Post light HU 390px mobile",
    kind: "POST",
    theme: "light",
    locale: "hu",
    width: 390,
  },
  {
    name: "Homepage light HU 1024px narrow sidebar",
    kind: "HOMEPAGE",
    theme: "light",
    locale: "hu",
    width: 1024,
  },
  {
    name: "Homepage dark EN 390px mobile",
    kind: "HOMEPAGE",
    theme: "dark",
    locale: "en",
    width: 390,
  },
];

const screenshotDirectory = join(tmpdir(), "nextpress-private-panel");

export function registerPanelLayout() {
  describe("Private draft panel disclosures", () => {
    it.each(combinations)(
      "$name: full-width rows, a single divider, a 44px target and keyboard disclosure",
      async (combination) => {
        // Homepage editing needs the editor role, as the Homepage is not owned by the rehearsal author.
        if (combination.kind === "HOMEPAGE") {
          await withUserRole("b04-editor", () => runCombination(combination));
        } else {
          await runCombination(combination);
        }
      },
      180000,
    );
  });
}

type Combination = (typeof combinations)[number];

async function runCombination(combination: Combination) {
  await startApp("admin", 49311);
  const browser = await browserForRehearsal();
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    configureBrowserPage(page);
    // The sign-in page follows the locale cookie, so the preferences are applied once signed in.
    await signIn(page);
    await context.addCookies([
      { name: "theme", value: combination.theme, url: adminOrigin },
      {
        name: "admin-locale",
        value: combination.locale,
        url: adminOrigin,
      },
    ]);
    await page.setViewportSize({ width: combination.width, height: 900 });
    await openEditor(page, combination.kind);

    if (combination.kind === "HOMEPAGE") {
      await recoverHomepageDraft(page, combination.locale);
    }

    const panel = page.locator("#private-publication > section");
    await panel
      .waitFor({ state: "visible", timeout: 20_000 })
      .catch(async () => {
        const text = (await page.locator("body").innerText()).replace(
          /\s+/g,
          " ",
        );
        throw new Error(
          `${combination.name}: the private draft panel did not render. Page text: ${text.slice(0, 500)}`,
        );
      });
    await browserExpect(panel.locator("details")).toHaveCount(2);
    await verifyCollapsedRows(page, panel, combination.name);
    await saveScreenshot(panel, combination.name, "collapsed");
    // Private editing adds links and a status to the shared action header; that header must fit too.
    await verifyEditorHeader(page, combination);
    await verifyKeyboardDisclosure(page, panel);
    await verifyExpandedRows(page, panel, combination.name);
    await page.setViewportSize({ width: combination.width, height: 1600 });
    await saveScreenshot(panel, combination.name, "expanded");
  } finally {
    await context.close();
  }
}

// The rehearsal's earlier Homepage preview leaves an unrecovered private revision; the editor asks
// before it shows the panel, so the case takes the recovery the editor offers.
async function recoverHomepageDraft(page: Page, locale: "en" | "hu") {
  const label =
    locale === "en"
      ? "Recover private draft"
      : "Privát piszkozat helyreállítása";

  const recover = page.getByRole("button", { name: label, exact: true });

  const offered = await recover
    .waitFor({ state: "visible", timeout: 5_000 })
    .then(
      () => true,
      () => false,
    );

  if (offered) {
    await recover.click();
  }
}

async function openEditor(page: Page, kind: Kind) {
  if (kind === "HOMEPAGE") {
    const { ensureSystemHomepage } =
      await import("@/lib/services/system-homepage");
    await ensureSystemHomepage();
    await page.goto(`${adminOrigin}/admin/homepage`);

    return;
  }

  const source = await seed(kind);
  await page.goto(
    `${adminOrigin}/admin/${kind === "PAGE" ? "pages" : "posts"}/${source.id}`,
  );
}

type RowGeometry = {
  open: boolean;
  summary: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    height: number;
  };
  borderTop: string;
  borderBottom: string;
  background: string;
  iconLeft: number | null;
  titleLeft: number | null;
  bodyLeft: number | null;
  summaryOverflow: number;
  // How far an expanded body's content runs past its disclosure; zero when nothing is clipped.
  bodyOverflow: number;
};

type PanelGeometry = {
  innerLeft: number;
  innerRight: number;
  pageOverflow: number;
  overflowing: string[];
  panelOverflow: number;
  rows: RowGeometry[];
};

async function readGeometry(panel: Locator): Promise<PanelGeometry> {
  return panel.evaluate((section) => {
    const inner = section.getBoundingClientRect();
    const innerLeft = inner.left + section.clientLeft;
    const rows = Array.from(section.querySelectorAll("details")).map(
      (details) => {
        const summary = details.querySelector("summary");

        if (!summary) {
          throw new Error("A private draft disclosure has no summary");
        }

        const box = summary.getBoundingClientRect();
        const style = getComputedStyle(details);
        const icon = summary.querySelector("svg");
        const title = summary.querySelector("span");
        const body = details.querySelector(":scope > div");
        const bodyContent = body?.firstElementChild ?? null;

        return {
          open: details.open,
          summary: {
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
            height: box.height,
          },
          borderTop: style.borderTopWidth,
          borderBottom: style.borderBottomWidth,
          background: getComputedStyle(summary).backgroundColor,
          iconLeft: icon ? icon.getBoundingClientRect().left : null,
          titleLeft: title ? title.getBoundingClientRect().left : null,
          bodyLeft:
            details.open && bodyContent
              ? bodyContent.getBoundingClientRect().left
              : null,
          summaryOverflow: summary.scrollWidth - summary.clientWidth,
          bodyOverflow:
            details.open && body?.lastElementChild
              ? Math.max(
                  0,
                  body.lastElementChild.getBoundingClientRect().bottom -
                    details.getBoundingClientRect().bottom,
                )
              : 0,
        };
      },
    );

    // The widest elements past the viewport, so an overflow names what causes it.
    const overflowing = Array.from(document.body.querySelectorAll("*"))
      .filter(
        (element) =>
          element.getBoundingClientRect().right > window.innerWidth + 1,
      )
      .slice(0, 4)
      .map(
        (element) =>
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)} right=${Math.round(element.getBoundingClientRect().right)}`,
      );

    return {
      overflowing,
      innerLeft,
      innerRight: innerLeft + section.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      panelOverflow: section.scrollWidth - section.clientWidth,
      rows,
    };
  });
}

async function verifyCollapsedRows(page: Page, panel: Locator, name: string) {
  const geometry = await readGeometry(panel);
  const [schedule, history] = geometry.rows;

  if (!schedule || !history) {
    throw new Error(`${name}: both disclosures must render`);
  }

  for (const [label, row] of [
    ["Schedule", schedule],
    ["History", history],
  ] as const) {
    vitestExpect(
      row.summary.height,
      `${name}: ${label} row is at least 44px`,
    ).toBeGreaterThanOrEqual(44);
    vitestExpect(
      Math.abs(row.summary.left - geometry.innerLeft),
      `${name}: ${label} row starts at the panel edge`,
    ).toBeLessThanOrEqual(1);
    vitestExpect(
      Math.abs(row.summary.right - geometry.innerRight),
      `${name}: ${label} row ends at the panel edge`,
    ).toBeLessThanOrEqual(1);
    vitestExpect(
      row.summaryOverflow,
      `${name}: ${label} text is not clipped`,
    ).toBeLessThanOrEqual(1);
  }

  // The rows touch: no gap, and one divider between them.
  vitestExpect(
    history.summary.top - schedule.summary.bottom,
    `${name}: no gap between the rows`,
  ).toBeLessThanOrEqual(1);
  vitestExpect(
    schedule.borderBottom,
    `${name}: one divider under Schedule`,
  ).toBe("1px");
  vitestExpect(
    history.borderTop,
    `${name}: no second divider above History`,
  ).toBe("0px");

  // Icon and title sit on the same left edge in both rows.
  vitestExpect(
    Math.abs((schedule.iconLeft ?? 0) - (history.iconLeft ?? 0)),
    `${name}: icons align`,
  ).toBeLessThanOrEqual(1);
  vitestExpect(
    Math.abs((schedule.titleLeft ?? 0) - (history.titleLeft ?? 0)),
    `${name}: titles align`,
  ).toBeLessThanOrEqual(1);
  vitestExpect(
    geometry.panelOverflow,
    `${name}: the panel does not clip horizontally`,
  ).toBeLessThanOrEqual(1);

  // Hover covers the whole row: the top-right and bottom-left corners show the hover background too.
  const summaries = panel.locator("details > summary");

  for (let index = 0; index < 2; index += 1) {
    const summary = summaries.nth(index);
    const box = await summary.boundingBox();

    if (!box) {
      throw new Error(`${name}: a disclosure row is not rendered`);
    }

    for (const position of [
      { x: box.width - 4, y: 4 },
      { x: 4, y: box.height - 4 },
    ]) {
      await summary.hover({ position });
      await browserExpect
        .poll(() =>
          summary.evaluate(
            (element) => getComputedStyle(element).backgroundColor,
          ),
        )
        .not.toBe("rgba(0, 0, 0, 0)");
    }
  }
}

async function verifyKeyboardDisclosure(page: Page, panel: Locator) {
  const schedule = panel.locator("details").nth(0).locator("summary");
  await focusByKeyboard(page, schedule);
  // A visible focus indicator: a solid outline on the keyboard-focused row.
  const outline = await schedule.evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      visible: element.matches(":focus-visible"),
    };
  });
  vitestExpect(outline.visible, "The focused row matches :focus-visible").toBe(
    true,
  );
  vitestExpect(outline.style, "The focused row has a solid outline").toBe(
    "solid",
  );
  vitestExpect(
    parseFloat(outline.width),
    "The focus outline is at least 1px",
  ).toBeGreaterThanOrEqual(1);

  await page.keyboard.press("Enter");
  await browserExpect(panel.locator("details").nth(0)).toHaveJSProperty(
    "open",
    true,
  );
  await page.keyboard.press("Enter");
  await browserExpect(panel.locator("details").nth(0)).toHaveJSProperty(
    "open",
    false,
  );
}

// A key press before the focus makes the focus a keyboard focus, so the row shows its indicator as it
// does for a Tab press; the row is then operated from the keyboard.
async function focusByKeyboard(page: Page, target: Locator) {
  await page.keyboard.press("Shift");
  await target.focus();
  await browserExpect(target).toBeFocused();
}

// The disclosures animate open for 180ms; measurements and screenshots wait until the heights stop
// changing, so they show the settled panel rather than a frame of the animation.
async function waitForSettledLayout(panel: Locator) {
  await panel.evaluate(async (section) => {
    const heights = () =>
      Array.from(section.querySelectorAll("details"))
        .map((details) => Math.round(details.getBoundingClientRect().height))
        .join(",");
    let previous = "";
    let stableFrames = 0;

    // Transitions on the disclosure content run on pseudo-elements, so the document's running
    // animations are checked as well as the measured heights.
    for (let frame = 0; frame < 120 && stableFrames < 6; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const current = heights();
      const running = document.getAnimations().length;
      stableFrames =
        current === previous && running === 0 ? stableFrames + 1 : 0;
      previous = current;
    }
  });
}

async function verifyExpandedRows(page: Page, panel: Locator, name: string) {
  const details = panel.locator("details");

  for (let index = 0; index < 2; index += 1) {
    await details.nth(index).locator("summary").click();
    await browserExpect(details.nth(index)).toHaveJSProperty("open", true);
  }

  await waitForSettledLayout(panel);

  const geometry = await readGeometry(panel);
  const [schedule, history] = geometry.rows;

  if (!schedule || !history) {
    throw new Error(`${name}: both disclosures must render when expanded`);
  }

  for (const [label, row] of [
    ["Schedule", schedule],
    ["History", history],
  ] as const) {
    vitestExpect(
      row.bodyOverflow,
      `${name}: ${label} content is not clipped`,
    ).toBeLessThanOrEqual(1);
  }

  for (const [label, row] of [
    ["Schedule", schedule],
    ["History", history],
  ] as const) {
    // Expanded content lines up with the row's icon, the content edge both rows share.
    vitestExpect(
      row.bodyLeft,
      `${name}: ${label} content renders`,
    ).not.toBeNull();
    vitestExpect(
      Math.abs((row.bodyLeft ?? 0) - (row.iconLeft ?? 0)),
      `${name}: ${label} content aligns with the icon`,
    ).toBeLessThanOrEqual(1);
  }

  vitestExpect(
    geometry.panelOverflow,
    `${name}: expanded panel does not clip`,
  ).toBeLessThanOrEqual(1);
}

// The shared editor action header in private editing: its group must hold every control at this width.
async function verifyEditorHeader(page: Page, combination: Combination) {
  const measured = await page.evaluate(() => {
    const slot = document.querySelector(".admin-header-actions-slot");
    const group = slot?.querySelector(".admin-action-controls");
    const actions = slot?.querySelector(".admin-editor-buttons");
    const save = slot?.querySelector(".admin-editor-submit");

    if (!slot || !group || !actions || !save) {
      return null;
    }

    const groupBox = group.getBoundingClientRect();
    const controls = Array.from(actions.querySelectorAll("a, button")).filter(
      (element) => element.getBoundingClientRect().width > 0,
    );

    return {
      actionsOverflow: actions.scrollWidth - actions.clientWidth,
      groupOutside: controls
        .filter((element) => {
          const box = element.getBoundingClientRect();

          return box.right > groupBox.right + 1 || box.left < groupBox.left - 1;
        })
        .map((element) => element.textContent?.trim().slice(0, 40) ?? ""),
      clipped: controls
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map((element) => element.textContent?.trim().slice(0, 40) ?? ""),
      saveRatio:
        save.getBoundingClientRect().width /
        actions.getBoundingClientRect().width,
    };
  });

  if (!measured) {
    throw new Error(
      `${combination.name}: the editor action header is not rendered`,
    );
  }

  vitestExpect(
    measured.actionsOverflow,
    `${combination.name}: the header action group fits`,
  ).toBeLessThanOrEqual(1);
  vitestExpect(
    measured.groupOutside,
    `${combination.name}: no header control leaves the group`,
  ).toEqual([]);
  vitestExpect(
    measured.clipped,
    `${combination.name}: no header label is clipped`,
  ).toEqual([]);

  if (combination.width < 768) {
    vitestExpect(
      measured.saveRatio,
      `${combination.name}: Save is full width on phones`,
    ).toBeGreaterThanOrEqual(0.95);
  }

  await mkdir(screenshotDirectory, { recursive: true });
  const slug = combination.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  await page.locator(".admin-header-actions-slot").screenshot({
    path: join(screenshotDirectory, `${slug}-header.png`),
  });
}

async function saveScreenshot(
  panel: Locator,
  name: string,
  state: "collapsed" | "expanded",
) {
  await mkdir(screenshotDirectory, { recursive: true });
  const slug = name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

  await panel.screenshot({
    path: join(screenshotDirectory, `${slug}-${state}.png`),
  });
}
