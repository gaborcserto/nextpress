import {
  EditorialPageSchema,
  HomepageSelectionSchema,
} from "@nextpress/shared/api-contracts";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expectSegmentedControlReady } from "./admin-design-support";
import { signInAsAdmin } from "./admin-session";
import { headers, png } from "./media-library.support";

const headerScreenshotDirectory = join(tmpdir(), "nextpress-header-mobile");

const desktop = { width: 1440, height: 1000 };

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error("Expected the element to be rendered");
  }

  return box;
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(overflow, `Horizontal overflow at ${page.url()}`).toBeLessThanOrEqual(
    1,
  );
}

test("Taxonomy places the section switch before search, all at the same control height", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await signInAsAdmin(page);
  await page.goto("/admin/taxonomy");

  const toolbar = page.locator("form.admin-filter-toolbar");
  const sections = await boxOf(toolbar.locator("nav").first());
  const search = await boxOf(toolbar.getByRole("searchbox"));
  const usage = await boxOf(toolbar.getByRole("combobox").first());

  expect(sections.x).toBeLessThan(search.x);
  expect(search.x).toBeLessThan(usage.x);
  expect(Math.round(sections.height)).toBe(Math.round(search.height));
  expect(Math.round(usage.height)).toBe(Math.round(search.height));
  await expectNoOverflow(page);
});

test("Media toolbar keeps controls contained with matching heights and uniform tiles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsAdmin(page);
  const uploaded = await page.request.post("/api/media", {
    headers: { origin: "http://localhost:49201" },
    data: {
      filename: "layout.png",
      mime: "image/png",
      alt: "Layout fixture",
      data: "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
    },
  });
  expect(uploaded.status()).toBe(201);
  await page.goto("/admin/media");

  const toolbar = page.locator("form.admin-filter-toolbar");
  const controls = toolbar.locator(":scope > *");
  const count = await controls.count();
  const toolbarBox = await boxOf(toolbar);

  for (let index = 0; index < count; index += 1) {
    const control = await boxOf(controls.nth(index));
    expect(control.x).toBeGreaterThanOrEqual(toolbarBox.x);
    expect(control.x + control.width).toBeLessThanOrEqual(
      toolbarBox.x + toolbarBox.width + 1,
    );
  }

  const viewToggle = await boxOf(toolbar.locator('[role="group"]').last());

  const search = await boxOf(
    toolbar.getByRole("textbox", { name: "Search media" }),
  );

  expect(Math.round(viewToggle.height)).toBeLessThanOrEqual(
    Math.round(search.height),
  );

  const tiles = page.locator('[class*="assetGrid"] > *');
  const sizes = new Set<string>();

  for (let index = 0; index < (await tiles.count()); index += 1) {
    const box = await boxOf(tiles.nth(index));
    sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`);
  }

  expect(sizes.size, "media cards and the upload tile differ in size").toBe(1);
  await expectNoOverflow(page);
});

test("Home page featured panels keep identical widths, stack vertically, and do not shift in either mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signInAsAdmin(page);
  const headers = {
    origin: "http://localhost:49201",
    "content-type": "application/json",
  };
  const selection = await page.request.get("/api/pages?select=homepage");
  expect(selection.status()).toBe(200);
  const id = HomepageSelectionSchema.parse(await selection.json()).id;

  if (!id) {
    throw new Error(
      "The installation must create the Homepage before this test runs",
    );
  }

  const detail = await page.request.get(`/api/pages/${id}`);
  expect(detail.status()).toBe(200);
  const current = EditorialPageSchema.parse((await detail.json()).item);
  const composition = current.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS;

  const saved = await page.request.put(`/api/pages/${id}`, {
    headers,
    data: {
      expectedVersion: current.workingVersion,
      homepageComposition: {
        ...composition,
        carousel: {
          ...composition.carousel,
          enabled: true,
          visibleOn: { minimal: true, magazine: true },
        },
        // The layout is set explicitly: other specs in the shared session may leave a different one.
        featured: { ...composition.featured, enabled: true, layout: "lead" },
      },
    },
  });
  expect(saved.status()).toBe(200);
  await page.goto("/admin/homepage");
  await expect(page).toHaveURL(/\/admin\/homepage$/);

  // Rows are found by their titles. Positions depend on which rows have rendered, and a row can
  // appear after another has already been measured.
  const rowNamed = (name: string) =>
    page.locator("ol[data-sortable-list] > li").filter({
      has: page.getByRole("heading", { name, level: 3, exact: true }),
    });
  const carousel = rowNamed("Featured carousel");
  const featured = rowNamed("Featured stories");
  await expect(carousel).toBeVisible({ timeout: 30_000 });
  await expect(featured).toBeVisible({ timeout: 30_000 });

  const carouselBox = await boxOf(carousel);
  const featuredBox = await boxOf(featured);

  expect(Math.round(carouselBox.width)).toBe(Math.round(featuredBox.width));
  expect(Math.round(carouselBox.x)).toBe(Math.round(featuredBox.x));
  expect(featuredBox.y).toBeGreaterThan(carouselBox.y + carouselBox.height - 1);

  // The mode control lives in the row's settings, which open from the row header.
  await carousel.locator("details > summary").click();
  const mode = carousel.getByRole("group", { name: "Selection" });
  await expectSegmentedControlReady(mode);
  const manual = mode.getByRole("button", { name: /^(Manual|Kézi)$/ });
  const modeX = (await boxOf(mode)).x;

  await manual.click();
  await expect(manual).toHaveAttribute("aria-pressed", "true");
  expect(Math.round((await boxOf(mode)).x)).toBe(Math.round(modeX));
  expect(Math.round((await boxOf(carousel)).width)).toBe(
    Math.round(carouselBox.width),
  );
  await expectNoOverflow(page);
});

test("Homepage section rows keep their switch and disclosure inside each row at every width", async ({
  page,
}) => {
  await signInAsAdmin(page);

  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/homepage");

    // The editor shows only the sections the public template renders, so the rows are read from the page.
    const headings = page.locator(
      "ol[data-sortable-list] > li [role='heading'][aria-level='3']",
    );
    await expect(headings.first()).toBeVisible({ timeout: 30_000 });
    const names = await headings.allTextContents();
    expect(names.length).toBeGreaterThan(0);

    for (const name of names) {
      const card = page.locator("ol[data-sortable-list] > li").filter({
        has: page.getByRole("heading", { name, level: 3, exact: true }),
      });
      await expect(card).toBeVisible({ timeout: 30_000 });
      const cardBox = await boxOf(card);

      for (const control of [
        card.getByRole("button", {
          name: new RegExp(`^(Show|Hide) ${name} (on|from) the homepage$`),
        }),
        card.locator("details > summary"),
      ]) {
        const box = await boxOf(control);

        expect(
          box.x,
          `${name} control left edge at ${width}px`,
        ).toBeGreaterThanOrEqual(cardBox.x - 1);
        expect(
          box.x + box.width,
          `${name} control right edge at ${width}px`,
        ).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
      }
    }

    await expectNoOverflow(page);
  }
});

test("Homepage editor uses the Page editor columns, with publishing beside the content and stacked on phones", async ({
  page,
}) => {
  await signInAsAdmin(page);

  // Both editors render the same two-column frame, so the Page editor is the reference for proportions.
  const columnsOf = async (path: string, width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    const primary = page.locator(".admin-writing-primary").first();
    const aside = page.locator(".admin-editor-aside").first();
    await expect(primary).toBeVisible({ timeout: 30_000 });
    await expect(aside).toBeVisible();
    // The manual selection animates its height when it opens; measure once the columns stop moving.
    let previous = "";
    await expect
      .poll(
        async () => {
          const snapshot = await page.evaluate(() =>
            JSON.stringify(
              Array.from(
                document.querySelectorAll(
                  ".admin-writing-primary, .admin-editor-aside",
                ),
              ).map((element) => element.getBoundingClientRect().toJSON()),
            ),
          );

          const stable = snapshot === previous;
          previous = snapshot;

          return stable;
        },
        { timeout: 20_000 },
      )
      .toBe(true);

    return { primary: await boxOf(primary), aside: await boxOf(aside) };
  };

  for (const width of [1440, 1024]) {
    const reference = await columnsOf("/admin/pages/new", width);
    const homepage = await columnsOf("/admin/homepage", width);

    const beside = (columns: {
      primary: Awaited<ReturnType<typeof boxOf>>;
      aside: Awaited<ReturnType<typeof boxOf>>;
    }) => columns.aside.x > columns.primary.x + columns.primary.width - 1;

    // The Homepage follows the Page editor at every width: side by side where the Page editor is, stacked otherwise.
    expect(
      beside(homepage),
      `Homepage arrangement matches the Page editor at ${width}px`,
    ).toBe(beside(reference));

    if (beside(reference)) {
      expect(
        Math.abs(homepage.primary.y - homepage.aside.y),
        `Homepage columns share a top edge at ${width}px`,
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(homepage.primary.width - reference.primary.width),
        `Homepage primary width matches the Page editor at ${width}px`,
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(homepage.aside.width - reference.aside.width),
        `Homepage aside width matches the Page editor at ${width}px`,
      ).toBeLessThanOrEqual(1);
    }

    await expectNoOverflow(page);
  }

  const phone = await columnsOf("/admin/homepage", 390);

  expect(
    phone.aside.y,
    "Homepage aside stacks below the content on phones",
  ).toBeGreaterThanOrEqual(phone.primary.y + phone.primary.height - 1);
  expect(Math.abs(phone.aside.width - phone.primary.width)).toBeLessThanOrEqual(
    1,
  );
  await expectNoOverflow(page);
});

test("Settings General uses two independent columns and Authentication an asymmetric split", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await signInAsAdmin(page);
  await page.goto("/admin/settings");

  const columns = page.locator(".admin-settings-column");
  await expect(columns).toHaveCount(2);
  const left = await boxOf(columns.nth(0));
  const right = await boxOf(columns.nth(1));

  expect(left.x).toBeLessThan(right.x);
  expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);

  // Date and time sits with the site panels; SEO & Discovery opens the right column.
  const dateTime = await boxOf(page.locator('[data-slot="date-time"]'));
  const seo = await boxOf(page.locator('[data-slot="seo-discovery"]'));
  expect(dateTime.x).toBeLessThan(right.x);
  expect(seo.x).toBeGreaterThanOrEqual(right.x - 1);
  expect(seo.y).toBeLessThanOrEqual(right.y + 1);

  const accountDefaults = await boxOf(page.locator('[data-slot="account"]'));
  const oauth = await boxOf(page.locator('[data-slot="oauth"]'));

  expect(Math.abs(accountDefaults.width - oauth.width)).toBeLessThanOrEqual(1);
  await expectNoOverflow(page);
});

test("Admin editors and settings do not overflow on phone-width screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAsAdmin(page);

  for (const path of [
    "/admin/settings",
    "/admin/taxonomy",
    "/admin/media",
    "/admin/homepage",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expectNoOverflow(page);
  }
});

// Column geometry of the Pages and Posts tables, read from the rendered header and first body row.
type ColumnGeometry = {
  display: string;
  tableWidth: number;
  tableLeft: number;
  tableRight: number;
  headers: { text: string; left: number; right: number; width: number }[];
  body: { left: number; right: number; width: number }[] | null;
  pageOverflow: number;
};

async function readColumnGeometry(page: Page): Promise<ColumnGeometry> {
  return page
    .locator("table")
    .first()
    .evaluate((table) => {
      const visible = (element: Element) =>
        getComputedStyle(element).display !== "none";

      const measure = (element: Element) => {
        const box = element.getBoundingClientRect();

        return { left: box.left, right: box.right, width: box.width };
      };
      const headers = Array.from(table.querySelectorAll("thead th"))
        .filter(visible)
        .map((header) => ({
          text: header.textContent?.trim() ?? "",
          ...measure(header),
        }));
      const firstRow = table.querySelector("tbody tr");
      const cells = firstRow
        ? Array.from(firstRow.children).filter(visible)
        : [];

      const tableBox = table.getBoundingClientRect();
      // An empty table has one spanning cell, so only the header-to-table relation is checked.
      const body = cells.length === headers.length ? cells.map(measure) : null;

      return {
        display: getComputedStyle(table).display,
        tableWidth: tableBox.width,
        tableLeft: tableBox.left,
        tableRight: tableBox.right,
        headers,
        body,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
}

// Each assertion names the defect it guards: overlap, misalignment, starved or empty columns, and
// a header row that stops short of the table.
function expectColumnGeometry(
  geometry: ColumnGeometry,
  context: string,
  emptyTable: boolean,
) {
  expect(
    geometry.pageOverflow,
    `${context}: page overflow`,
  ).toBeLessThanOrEqual(1);

  // Headers that take space must not overlap their neighbours.
  geometry.headers.forEach((header, index) => {
    expect(
      header.width,
      `${context}: ${header.text} has width`,
    ).toBeGreaterThan(40);
    const next = geometry.headers[index + 1];

    if (next) {
      expect(
        header.right,
        `${context}: ${header.text} overlaps ${next.text}`,
      ).toBeLessThanOrEqual(next.left + 1);
    }
  });

  const first = geometry.headers[0];
  const last = geometry.headers[geometry.headers.length - 1];
  expect(
    Math.abs((first?.left ?? 0) - geometry.tableLeft),
    `${context}: header starts at the table edge`,
  ).toBeLessThanOrEqual(2);
  expect(
    Math.abs((last?.right ?? 0) - geometry.tableRight),
    `${context}: header covers the table width`,
  ).toBeLessThanOrEqual(2);

  if (!emptyTable && geometry.body) {
    geometry.headers.forEach((header, index) => {
      const cell = geometry.body![index]!;
      expect(
        Math.abs(header.left - cell.left),
        `${context}: ${header.text} aligns with its body column (left)`,
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(header.right - cell.right),
        `${context}: ${header.text} aligns with its body column (right)`,
      ).toBeLessThanOrEqual(1);
    });
  }
}

test("Pages and Posts tables keep header and body columns aligned, unoverlapped and sized at every width", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await signInAsAdmin(page);

  for (const [path, endpoint, layout] of [
    ["/admin/pages", "/api/pages", "STANDARD"],
    ["/admin/posts", "/api/post", undefined],
  ] as const) {
    const created = await page.request.post(endpoint, {
      headers: { origin: "http://localhost:49201" },
      data: {
        type: endpoint === "/api/pages" ? "PAGE" : "POST",
        title: `Column geometry fixture ${path.split("/").pop()}`,
        slug: `column-geometry-${path.split("/").pop()}`,
        status: "DRAFT",
        tagIds: [],
        ...(layout ? { layout } : {}),
      },
    });
    expect(
      created.status(),
      `Create ${path} fixture: ${await created.text()}`,
    ).toBe(201);
  }

  const widths = [390, 768, 820, 1024, 1280, 1440, 1920];

  for (const path of ["/admin/pages", "/admin/posts"]) {
    for (const emptyTable of [false, true]) {
      const url = emptyTable ? `${path}?q=no-such-column-geometry-row` : path;

      for (const sidebarCollapsed of [false, true]) {
        for (const width of widths) {
          await page.setViewportSize({ width, height: 1000 });
          await page.goto(url);
          await expect(page.locator("table").first()).toBeVisible({
            timeout: 30_000,
          });

          const collapse = page.getByRole("button", {
            name: "Collapse",
            exact: true,
          });
          const expand = page.getByRole("button", {
            name: "Expand sidebar",
          });

          // The rail collapses only where it is docked; below that the navigation is a drawer, so the state is not applied.
          if (sidebarCollapsed) {
            if (await collapse.isVisible()) {
              await collapse.click();
              await expect(expand).toBeVisible();
            }
          } else if (await expand.isVisible()) {
            await expand.click();
            await expect(collapse).toBeVisible();
          }

          const context = `${path} ${emptyTable ? "empty" : "populated"} ${sidebarCollapsed ? "collapsed" : "expanded"} ${width}px`;
          const geometry = await readColumnGeometry(page);

          // Below the table breakpoint the list becomes cards; only the page width is checked there.
          if (geometry.display !== "table") {
            expect(
              geometry.pageOverflow,
              `${context}: page overflow`,
            ).toBeLessThanOrEqual(1);
            continue;
          }

          expectColumnGeometry(geometry, context, emptyTable);
          const title = geometry.headers[1];
          expect(
            title?.width,
            `${context}: Title keeps its width`,
          ).toBeGreaterThanOrEqual(160);
          const actions = geometry.headers[geometry.headers.length - 1];
          expect(
            actions?.width,
            `${context}: Actions width`,
          ).toBeGreaterThanOrEqual(130);
        }
      }
    }
  }
});

// Realistic long titles: a sentence that wraps far past the Title column, and an unbroken identifier
// that cannot wrap at all. Both must stay on one line and truncate rather than widen the column.
const longTitles = [
  "Quarterly financial results and the detailed reconciliation of regional revenue, currency adjustments and forecast variance for the international operations board review",
  "International_product_catalogue_export_reconciliation_2026_final_revised_version_seven_draft_copy_archived",
];

test("Long Pages and Posts titles stay on one line with an ellipsis, a full tooltip and fixed columns at every width", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await signInAsAdmin(page);

  for (const [path, endpoint, layout] of [
    ["/admin/pages", "/api/pages", "STANDARD"],
    ["/admin/posts", "/api/post", undefined],
  ] as const) {
    for (const [index, title] of longTitles.entries()) {
      const created = await page.request.post(endpoint, {
        headers: { origin: "http://localhost:49201" },
        data: {
          type: endpoint === "/api/pages" ? "PAGE" : "POST",
          title,
          slug: `long-title-${index}-${path.split("/").pop()}`,
          status: "DRAFT",
          tagIds: [],
          ...(layout ? { layout } : {}),
        },
      });
      expect(
        created.status(),
        `Create ${path} long title fixture: ${await created.text()}`,
      ).toBe(201);
    }
  }

  for (const path of ["/admin/pages", "/admin/posts"]) {
    for (const width of [390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(path);
      await expect(page.locator("table").first()).toBeVisible({
        timeout: 30_000,
      });
      const geometry = await readColumnGeometry(page);

      for (const title of longTitles) {
        const context = `${path} ${width}px long title "${title.slice(0, 24)}"`;
        const link = page.getByRole("link", { name: title, exact: true });
        await expect(link).toBeVisible();
        const measured = await link.evaluate((anchor) => {
          const text = anchor.querySelector(".admin-ellipsis");
          const cell = anchor.closest("th, td");

          if (!text || !cell) {
            throw new Error("The title link has no truncated text or cell");
          }

          // The full text width is measured separately: a title that fits its column is not truncated.
          const range = document.createRange();
          range.selectNodeContents(text);

          return {
            height: text.getBoundingClientRect().height,
            fontSize: parseFloat(getComputedStyle(text).fontSize),
            textWidth: range.getBoundingClientRect().width,
            visibleWidth: text.clientWidth,
            textOverflow: getComputedStyle(text).textOverflow,
            linkRight: anchor.getBoundingClientRect().right,
            cellRight: cell.getBoundingClientRect().right,
          };
        });

        const truncated = measured.textWidth > measured.visibleWidth;

        // A single line is about 1.4 times the font size; a wrapped title would be at least twice that.
        expect(
          measured.height,
          `${context}: title stays on one line`,
        ).toBeLessThanOrEqual(measured.fontSize * 1.6);
        expect(measured.textOverflow, `${context}: ellipsis`).toBe("ellipsis");
        expect(
          measured.linkRight,
          `${context}: title stays inside its cell`,
        ).toBeLessThanOrEqual(measured.cellRight + 1);

        // Only the table layout has columns to check; the card layout checks page width and tooltip.
        if (geometry.display === "table") {
          expectColumnGeometry(geometry, context, false);
        }

        expect(
          geometry.pageOverflow,
          `${context}: page overflow`,
        ).toBeLessThanOrEqual(1);

        // The tooltip carries the full title only when the visible text is cut off.
        await link.focus();
        const tooltip = page.getByRole("tooltip");

        if (truncated) {
          await expect(tooltip, `${context}: full title in tooltip`).toHaveText(
            title,
          );
        }

        await page.keyboard.press("Escape");
        await expect(tooltip).toHaveCount(0);
      }
    }
  }
});

// The publication date is the widest line in Status: "September" and the time must fit in the column.
const longAuthorName =
  "Alexandria Maximiliana Montgomery-Hernandez Fitzgerald-Okonkwo";

// Measures the content of every visible cell in the first populated row, so overflow into a neighbour
// shows up as content reaching past its cell's right edge.
async function readCellContentEdges(page: Page) {
  return page
    .locator("table.admin-content-table tbody tr")
    .first()
    .evaluate((row) => {
      return Array.from(row.children)
        .filter((cell) => getComputedStyle(cell).display !== "none")
        .map((cell) => {
          const cellBox = cell.getBoundingClientRect();
          let contentRight = 0;

          cell.querySelectorAll("*").forEach((element) => {
            const box = element.getBoundingClientRect();

            if (box.width > 0) {
              contentRight = Math.max(contentRight, box.right);
            }
          });

          return {
            cellRight: cellBox.right,
            contentRight: contentRight || cellBox.left,
          };
        });
    });
}

test("Publication dates, times and long titles stay inside their columns at every width in English and Hungarian", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await signInAsAdmin(page);
  const headers = { origin: "http://localhost:49201" };

  const renamed = await page.request.post("/api/auth/update-user", {
    headers,
    data: { name: longAuthorName },
  });
  expect(renamed.status(), "Set the long author name").toBe(200);

  for (const [path, endpoint, layout] of [
    ["/admin/pages", "/api/pages", "STANDARD"],
    ["/admin/posts", "/api/post", undefined],
  ] as const) {
    for (const [index, title] of longTitles.entries()) {
      const created = await page.request.post(endpoint, {
        headers,
        data: {
          type: endpoint === "/api/pages" ? "PAGE" : "POST",
          title,
          slug: `long-date-${index}-${path.split("/").pop()}`,
          status: "PUBLISHED",
          publishedAt: "2026-09-30T15:51:00.000Z",
          tagIds: [],
          ...(layout ? { layout } : {}),
        },
      });
      expect(
        created.status(),
        `Create ${path} published fixture: ${await created.text()}`,
      ).toBe(201);
    }
  }

  for (const locale of ["en", "hu"] as const) {
    await page
      .context()
      .addCookies([
        { name: "admin-locale", value: locale, url: "http://localhost:49201" },
      ]);

    for (const path of ["/admin/pages", "/admin/posts"]) {
      for (const width of [390, 768, 820, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(path);
        await expect(page.locator("table").first()).toBeVisible({
          timeout: 30_000,
        });
        const context = `${locale} ${path} ${width}px`;
        const geometry = await readColumnGeometry(page);

        expect(
          geometry.pageOverflow,
          `${context}: page overflow`,
        ).toBeLessThanOrEqual(1);

        if (geometry.display !== "table") {
          continue;
        }

        expectColumnGeometry(geometry, context, false);
        const edges = await readCellContentEdges(page);

        edges.forEach((edge, index) => {
          // Every cell keeps at least 4px clear of its right edge, so no content touches or crosses into the next column.
          expect(
            edge.contentRight,
            `${context}: cell ${index + 1} content stays inside its column`,
          ).toBeLessThanOrEqual(edge.cellRight - 4);
        });
      }
    }
  }
});

test("Homepage section rows are compact and open their settings directly below their header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsAdmin(page);
  await page.goto("/admin/homepage");

  const rows = page.locator("ol[data-sortable-list] > li");
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);

  // Each row header matches the Menus item rows: one line, about 3.25rem tall.
  for (let index = 0; index < count; index += 1) {
    const header = await boxOf(rows.nth(index).locator("details > summary"));

    expect(header.height, `Row ${index + 1} header height`).toBeLessThanOrEqual(
      60,
    );
  }

  const featuredRow = rows.filter({
    has: page.getByRole("heading", { name: "Featured stories", level: 3 }),
  });
  const summary = featuredRow.locator("details > summary");
  await summary.click();
  const settings = featuredRow.locator("details > div").first();
  await expect(settings).toBeVisible();

  // The settings open directly below the row header, aligned to the same left edge.
  const headerBox = await boxOf(summary);
  const settingsBox = await boxOf(settings);

  expect(
    Math.abs(settingsBox.y - (headerBox.y + headerBox.height)),
    "Settings sit directly below the row",
  ).toBeLessThanOrEqual(2);
  expect(
    Math.abs(settingsBox.x - headerBox.x),
    "Settings share the row's left edge",
  ).toBeLessThanOrEqual(1);
  await expectNoOverflow(page);
});

test("Dashboard media thumbnails stay at most 120px square and do not stretch the Content health panel", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signInAsAdmin(page);

  // Two uploads fill the populated state; the tiles are checked whatever the library already holds.
  for (const filename of [
    "dashboard-thumbnail-a.png",
    "dashboard-thumbnail-b.png",
  ]) {
    const upload = await page.request.post("/api/media", {
      headers,
      data: {
        filename,
        data: png.toString("base64"),
        mime: "image/png",
        alt: "Dashboard thumbnail",
      },
    });
    expect(upload.status(), `Upload ${filename}`).toBe(201);
  }

  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin");

    const media = page.getByRole("region", { name: "Media", exact: true });
    await expect(media).toBeVisible({ timeout: 30_000 });
    const tiles = media.locator(
      '[class*="mediaTile"], [class*="mediaPlaceholder"]',
    );
    await expect(tiles.first()).toBeVisible();
    const count = await tiles.count();
    expect(count, `Dashboard shows two media slots at ${width}px`).toBe(2);

    for (let index = 0; index < count; index += 1) {
      // The media list re-renders when its data arrives, so each tile is awaited before it is measured.
      await expect.poll(() => tiles.nth(index).boundingBox()).not.toBeNull();
      const box = await boxOf(tiles.nth(index));
      const context = `Dashboard media slot ${index + 1} at ${width}px`;

      expect(box.width, `${context} width`).toBeLessThanOrEqual(121);
      expect(box.height, `${context} height`).toBeLessThanOrEqual(121);
      expect(
        Math.abs(box.width - box.height),
        `${context} is square`,
      ).toBeLessThanOrEqual(1);
    }

    await expectNoOverflow(page);

    // Side by side, the Health panel keeps its own height: both panels start on the same top edge.
    if (width >= 896) {
      const health = media.locator("xpath=preceding-sibling::section[1]");
      const healthBox = await boxOf(health);
      const mediaBox = await boxOf(media);

      expect(
        Math.abs(healthBox.y - mediaBox.y),
        `Health and Media align at the top at ${width}px`,
      ).toBeLessThanOrEqual(1);
    }
  }
});

// The shared editor action header: the Homepage, Page and Post editors render it in the same slot, so
// one measurement covers all three. It reports what leaves the slot or the viewport, not only page width.
async function readEditorHeader(page: Page, context: string) {
  const measured = await page.evaluate(() => {
    const slot = document.querySelector(".admin-header-actions-slot");

    if (!slot) {
      return null;
    }

    const slotBox = slot.getBoundingClientRect();
    const controls = Array.from(slot.querySelectorAll("button, a")).filter(
      (element) => element.getBoundingClientRect().width > 0,
    );
    const group = slot.querySelector(".admin-action-controls");
    const secondaries = controls.filter(
      (element) => !element.classList.contains("admin-editor-submit"),
    );
    const rowsByTop = new Map<number, Element[]>();

    for (const element of secondaries) {
      const top = Math.round(element.getBoundingClientRect().top);

      rowsByTop.set(top, [...(rowsByTop.get(top) ?? []), element]);
    }

    const share = (element: Element) =>
      element.getBoundingClientRect().width /
      (slot.querySelector(".admin-editor-buttons")?.getBoundingClientRect()
        .width || 1);
    const loneShares = Array.from(rowsByTop.values())
      .filter((row) => row.length === 1)
      .map((row) => share(row[0] as Element));
    const pairedShares = Array.from(rowsByTop.values())
      .filter((row) => row.length === 2)
      .flatMap((row) => row.map(share));
    const groupBox = group ? group.getBoundingClientRect() : slotBox;
    const save = slot.querySelector(".admin-editor-submit");
    const actions = slot.querySelector(".admin-editor-buttons");
    const status = slot.querySelector(".admin-action-status");
    const outside = controls
      .filter((element) => {
        const box = element.getBoundingClientRect();

        return box.left < slotBox.left - 1 || box.right > slotBox.right + 1;
      })
      .map((element) => element.textContent?.trim().slice(0, 40) ?? "");
    const clipped = controls
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.textContent?.trim().slice(0, 40) ?? "");

    return {
      groupOutside: controls
        .filter((element) => {
          const box = element.getBoundingClientRect();

          return box.right > groupBox.right + 1 || box.left < groupBox.left - 1;
        })
        .map((element) => element.textContent?.trim().slice(0, 40) ?? ""),
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      slotWidth: slotBox.width,
      statusOverflow: status
        ? status.getBoundingClientRect().right - slotBox.right
        : 0,
      outside,
      clipped,
      actionsOverflow: actions ? actions.scrollWidth - actions.clientWidth : 0,
      minControlHeight: Math.min(
        ...controls.map((element) => element.getBoundingClientRect().height),
      ),
      saveWidth: save ? save.getBoundingClientRect().width : null,
      loneShares,
      pairedShares,
      actionsWidth: actions ? actions.getBoundingClientRect().width : null,
    };
  });

  if (!measured) {
    throw new Error(`${context}: the editor action header is not rendered`);
  }

  return measured;
}

test("Editor action headers fit every viewport for Homepage, Page and Post in English and Hungarian, normal and pending", async ({
  page,
}) => {
  test.setTimeout(900_000);
  await signInAsAdmin(page);
  const headers = {
    origin: "http://localhost:49201",
    "content-type": "application/json",
  };

  const pageResponse = await page.request.post("/api/pages", {
    headers,
    data: {
      type: "PAGE",
      title: "Header layout page",
      slug: "header-layout-page",
      status: "DRAFT",
      tagIds: [],
      layout: "STANDARD",
    },
  });
  expect(pageResponse.status(), "Create the header layout page").toBe(201);
  const pageId = (await pageResponse.json()).id as string;

  const postResponse = await page.request.post("/api/post", {
    headers,
    data: {
      type: "POST",
      title: "Header layout post",
      slug: "header-layout-post",
      status: "DRAFT",
      tagIds: [],
    },
  });
  expect(postResponse.status(), "Create the header layout post").toBe(201);
  const postId = (await postResponse.json()).id as string;

  const homepage = await page.request.get("/api/pages?select=homepage");
  expect(homepage.status()).toBe(200);
  const homepageId = HomepageSelectionSchema.parse(await homepage.json()).id;

  if (!homepageId) {
    throw new Error(
      "The installation must create the Homepage before this test runs",
    );
  }

  const editors = [
    {
      name: "Homepage",
      url: "/admin/homepage",
      recordApi: `/api/pages/${homepageId}`,
    },
    {
      name: "Page",
      url: `/admin/pages/${pageId}`,
      recordApi: `/api/pages/${pageId}`,
    },
    {
      name: "Post",
      url: `/admin/posts/${postId}`,
      recordApi: `/api/post/${postId}`,
    },
  ];

  // One handler holds only the PUT of a pending save, and only while a case asks for it.
  let holdSave: Promise<void> | null = null;
  await page.route("**/api/**", async (route) => {
    if (holdSave && route.request().method() === "PUT") {
      await holdSave;
    }

    await route.fallback();
  });

  for (const locale of ["en", "hu"] as const) {
    await page
      .context()
      .addCookies([
        { name: "admin-locale", value: locale, url: "http://localhost:49201" },
      ]);

    for (const width of [320, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });

      for (const editor of editors) {
        const context = `${editor.name} ${locale.toUpperCase()} ${width}px`;
        await page.goto(editor.url);
        const save = page.locator(".admin-editor-submit");
        await expect(save).toBeVisible({ timeout: 30_000 });
        // With no pending change, Save of an existing record stays disabled.
        await expect(save).toBeDisabled();

        const normal = await readEditorHeader(page, `${context} normal`);
        expectEditorHeader(normal, `${context} normal`, width);

        if (width < 768) {
          await saveHeaderScreenshot(
            page,
            `${editor.name}-${locale}-${width}px-normal`,
          );
        }

        // A real title edit makes the form dirty, which enables Save.
        await page
          .getByRole("textbox", {
            name: locale === "hu" ? "Cím" : "Title",
            exact: true,
          })
          .fill(`${editor.name} header ${locale} ${width}`);
        await expect(save).toBeEnabled();

        // Pending: the save request is held open so the loading state stays on screen.
        let release: () => void = () => {};
        holdSave = new Promise<void>((resolve) => {
          release = resolve;
        });
        await save.click();
        await expect(save).toHaveAttribute("aria-busy", "true");
        const pending = await readEditorHeader(page, `${context} pending`);
        expectEditorHeader(pending, `${context} pending`, width);

        if (width < 768) {
          await saveHeaderScreenshot(
            page,
            `${editor.name}-${locale}-${width}px-pending`,
          );
        }

        holdSave = null;
        release();
        await expect(save).not.toHaveAttribute("aria-busy", "true", {
          timeout: 30_000,
        });
        // The saved values are the form's new baseline, so Save is disabled again.
        await expect(save).toBeDisabled();
      }
    }
  }
});

// Screenshots of the phone header, kept for visual review of each editor, language and state.
async function saveHeaderScreenshot(page: Page, name: string) {
  await mkdir(headerScreenshotDirectory, { recursive: true });
  await page.locator(".admin-header-actions-slot").screenshot({
    path: join(
      headerScreenshotDirectory,
      `${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`,
    ),
  });
}

function expectEditorHeader(
  measured: Awaited<ReturnType<typeof readEditorHeader>>,
  context: string,
  width: number,
) {
  expect
    .soft(measured.pageOverflow, `${context}: no horizontal page overflow`)
    .toBeLessThanOrEqual(1);
  expect
    .soft(measured.outside, `${context}: no control leaves the header`)
    .toEqual([]);
  expect
    .soft(
      measured.groupOutside,
      `${context}: no control leaves its action group`,
    )
    .toEqual([]);
  expect
    .soft(measured.statusOverflow, `${context}: the status stays in the header`)
    .toBeLessThanOrEqual(1);
  expect.soft(measured.clipped, `${context}: no label is clipped`).toEqual([]);
  expect
    .soft(
      measured.actionsOverflow,
      `${context}: the action group does not overflow`,
    )
    .toBeLessThanOrEqual(1);

  if (width < 768) {
    expect
      .soft(
        measured.minControlHeight,
        `${context}: touch target is at least 44px`,
      )
      .toBeGreaterThanOrEqual(44);

    // A secondary action alone in its row spans the row; two that share a row keep the two columns.
    for (const share of measured.loneShares) {
      expect
        .soft(share, `${context}: a lone secondary action spans its row`)
        .toBeGreaterThanOrEqual(0.95);
    }

    for (const share of measured.pairedShares) {
      expect
        .soft(share, `${context}: paired secondary actions keep two columns`)
        .toBeGreaterThanOrEqual(0.4);
      expect
        .soft(share, `${context}: paired secondary actions keep two columns`)
        .toBeLessThanOrEqual(0.55);
    }

    // On phones the primary Save action spans the full width of the action group.
    expect
      .soft(
        (measured.saveWidth ?? 0) / (measured.actionsWidth ?? 1),
        `${context}: Save is full width on phones`,
      )
      .toBeGreaterThanOrEqual(0.95);
  }
}
