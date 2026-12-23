import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { expect, type Locator, type Page } from "@playwright/test";

import { adminPassword, currentAdminEmail } from "./admin-session";

const screenshotDirectory = ".notes/admin-redesign/screenshots-post-ds-01j1";
export const widths = [320, 390, 768, 1023, 1024, 1280, 1440, 1920];
export const adminDesignMedia = {
  colorScheme: "dark",
  reducedMotion: "reduce",
} as const;

/**
 * The theme trigger is disabled until React attaches its handlers, so an enabled trigger proves
 * the admin controls can respond. Playwright retries until that state is reached.
 */
export async function expectThemeControlReady(page: Page) {
  await expect(page.getByRole("button", { name: /^Theme:/ })).toBeEnabled();
}

/**
 * A segmented control sets its indicator attribute in a layout effect, which runs in the hydration
 * commit that attaches its segment handlers. Until then a click lands on server markup and is dropped,
 * so the attribute is the point at which a click on the control can change its state.
 */
export async function expectSegmentedControlReady(control: Locator) {
  await expect(control).toHaveAttribute("data-indicator-ready", "true");
}

export async function signIn(page: Page) {
  await expectThemeControlReady(page);
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
  await expect(
    page.getByRole("heading", { level: 1, name: /^(Good|Welcome)/ }),
  ).toBeVisible();
  await expectThemeControlReady(page);
}

export async function systemSurface(root: Locator) {
  return root.evaluate((element) => {
    const probe = element.ownerDocument.createElement("span");
    probe.style.color = "var(--surface-subtle)";
    element.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();

    return color;
  });
}

export async function selectTheme(
  page: Page,
  mode: "Light" | "Dark" | "System",
) {
  await expectThemeControlReady(page);
  await page.getByRole("button", { name: /^Theme:/ }).click();
  await page.getByRole("menuitemradio", { name: mode, exact: true }).click();
}

export async function screenshot(page: Page, name: string) {
  await page.screenshot({
    path: `${screenshotDirectory}/${name}.png`,
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

export async function expectNoPageOverflow(page: Page) {
  // Measure after the preceding resize has laid out; an immediate read can see a transient topbar width.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  const { overflow, elements } = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const elements =
      overflow > 1
        ? Array.from(document.querySelectorAll(".admin-workspace *"))
            .filter(
              (element) =>
                element.getBoundingClientRect().right > window.innerWidth + 1,
            )
            .slice(0, 8)
            .map(
              (element) =>
                `${element.tagName}.${element.className} ${element.textContent?.trim().slice(0, 60)}`,
            )
        : [];

    return { overflow, elements };
  });
  expect(
    overflow,
    `Unexpected page overflow at ${page.url()} with width ${page.viewportSize()?.width}. Outside viewport: ${elements.join(", ")}`,
  ).toBeLessThanOrEqual(1);
}

export async function expectHeaderAligned(page: Page) {
  const alignment = await page.evaluate(() => {
    const header = document.querySelector<HTMLElement>(".admin-topbar");
    const content = document.querySelector<HTMLElement>(".admin-content");
    const workspace = document.querySelector<HTMLElement>(".admin-workspace");

    if (!header || !content || !workspace) {
      throw new Error("Expected the Admin header and content workspace");
    }

    const headerBounds = header.getBoundingClientRect();
    const contentBounds = content.getBoundingClientRect();
    const styles = getComputedStyle(content);

    return {
      headerLeft: headerBounds.left,
      headerRight: headerBounds.right,
      contentLeft: contentBounds.left + Number.parseFloat(styles.paddingLeft),
      contentRight:
        contentBounds.right - Number.parseFloat(styles.paddingRight),
      workspaceLeft: workspace.getBoundingClientRect().left,
      workspaceRight: workspace.getBoundingClientRect().right,
      viewportWidth: window.innerWidth,
    };
  });

  if (alignment.viewportWidth < 1024) {
    expect(alignment.headerLeft).toBeCloseTo(alignment.workspaceLeft, 0);
    expect(alignment.headerRight).toBeCloseTo(alignment.workspaceRight, 0);
    expect(alignment.contentLeft).toBeGreaterThan(alignment.headerLeft);
    expect(alignment.contentRight).toBeLessThan(alignment.headerRight);
  } else {
    expect(alignment.headerLeft).toBeCloseTo(alignment.contentLeft, 0);
    expect(alignment.headerRight).toBeCloseTo(alignment.contentRight, 0);
  }
}

type SidebarDividers = {
  separatorCount: number;
  publishingSeparator: string;
  widths: number[];
  leftEdges: number[];
  borderWidths: string[];
};

export async function inspectSidebarDividers(page: Page) {
  const dividers = await page
    .locator(".admin-rail .admin-sidebar")
    .evaluate((sidebar) => {
      const heading = sidebar.querySelector<HTMLElement>(
        ".admin-sidebar-heading",
      );
      const sections = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          ".admin-sidebar-nav .admin-nav-section",
        ),
      );
      const footer = sidebar.querySelector<HTMLElement>(
        ".admin-sidebar-footer",
      );

      if (!heading || sections.length < 2 || !footer) {
        throw new Error("Expected the Admin sidebar divider structure");
      }

      const brand = heading.getBoundingClientRect();
      const brandSeparator = getComputedStyle(heading, "::after");
      const firstSection = getComputedStyle(sections[0], "::before");
      const administration = getComputedStyle(sections[1], "::before");
      const collapse = getComputedStyle(footer, "::before");
      const footerBounds = footer.getBoundingClientRect();
      const administrationBounds = sections[1].getBoundingClientRect();

      return {
        separatorCount:
          Number(brandSeparator.content !== "none") +
          Number(administration.content !== "none") +
          Number(collapse.content !== "none"),
        publishingSeparator: firstSection.content,
        widths: [
          Number.parseFloat(brandSeparator.width),
          Number.parseFloat(administration.width),
          Number.parseFloat(collapse.width),
        ],
        leftEdges: [
          brand.left + Number.parseFloat(brandSeparator.left),
          administrationBounds.left + Number.parseFloat(administration.left),
          footerBounds.left + Number.parseFloat(collapse.left),
        ],
        borderWidths: [
          brandSeparator.borderBottomWidth,
          administration.borderTopWidth,
          collapse.borderTopWidth,
        ],
      };
    });

  expectSidebarDividers(dividers);
}

function expectSidebarDividers(dividers: SidebarDividers) {
  expect(dividers.separatorCount, JSON.stringify(dividers)).toBe(3);
  expect(dividers.publishingSeparator).toBe("none");
  expect(dividers.widths[1]).toBeCloseTo(dividers.widths[0], 0);
  expect(dividers.widths[2]).toBeCloseTo(dividers.widths[0], 0);
  expect(dividers.leftEdges[1]).toBeCloseTo(dividers.leftEdges[0], 0);
  expect(dividers.leftEdges[2]).toBeCloseTo(dividers.leftEdges[0], 0);
  expect(new Set(dividers.borderWidths)).toEqual(new Set(["1px"]));
}

export async function expectCollapsedSidebarCentered(page: Page) {
  const positions = await page
    .locator(".admin-rail .admin-sidebar")
    .evaluate((sidebar) => {
      const bounds = sidebar.getBoundingClientRect();
      const center = bounds.left + bounds.width / 2;
      const icons = Array.from(
        sidebar.querySelectorAll<SVGElement>(".admin-nav-link svg"),
      ).map((icon) => {
        const rect = icon.getBoundingClientRect();

        return rect.left + rect.width / 2;
      });
      const active = sidebar.querySelector<HTMLElement>(
        '.admin-nav-link[aria-current="page"]',
      );
      const activeBounds = active?.getBoundingClientRect();
      const brand = sidebar
        .querySelector<HTMLElement>(".admin-wordmark")
        ?.getBoundingClientRect();

      return {
        center,
        icons,
        activeCenter: activeBounds
          ? activeBounds.left + activeBounds.width / 2
          : null,
        brandCenter: brand ? brand.left + brand.width / 2 : null,
      };
    });

  for (const icon of positions.icons) {
    expect(icon).toBeCloseTo(positions.center, 0);
  }

  expect(positions.activeCenter).toBeCloseTo(positions.center, 0);
  expect(positions.brandCenter).toBeCloseTo(positions.center, 0);
}

export async function inspectHeaderUtilities(page: Page) {
  const controls = page.locator(
    ".admin-topbar-controls > .admin-dropdown > .admin-button",
  );
  await expect(controls).toHaveCount(3);
  await expect
    .poll(async () =>
      controls
        .first()
        .evaluate((button) => getComputedStyle(button).borderRadius),
    )
    .not.toBe("0px");

  const metrics = await controls.evaluateAll((buttons) =>
    buttons.map((button) => {
      const bounds = button.getBoundingClientRect();
      const style = getComputedStyle(button);

      return {
        width: bounds.width,
        height: bounds.height,
        radius: style.borderRadius,
        transition: style.transitionDuration,
      };
    }),
  );

  expect(
    new Set(metrics.map(({ width }) => width)).size,
    JSON.stringify(metrics),
  ).toBe(1);
  expect(new Set(metrics.map(({ height }) => height)).size).toBe(1);
  expect(new Set(metrics.map(({ radius }) => radius)).size).toBe(1);
  expect(new Set(metrics.map(({ transition }) => transition)).size).toBe(1);

  const hoverBackgrounds: string[] = [];

  for (const control of await controls.all()) {
    await control.hover();
    await page.waitForTimeout(180);
    hoverBackgrounds.push(
      await control.evaluate(
        (button) => getComputedStyle(button).backgroundColor,
      ),
    );
  }

  expect(new Set(hoverBackgrounds).size).toBe(1);
  expect(hoverBackgrounds[0]).not.toBe("rgba(0, 0, 0, 0)");
}

export type PageFixture = {
  record: { id: string };
  slug: string;
  title: string;
};

/** Creates a draft page, runs the scenario, and deletes the page even when the scenario fails. */
export async function withPageFixture(
  page: Page,
  scenario: (fixture: PageFixture) => Promise<void>,
) {
  const origin = new URL(page.url()).origin;
  const title = "Szerkesztőségi ellenőrzés: árvíztűrő tükörfúrógép";
  const slug = `dialog-design-fixture-${crypto.randomUUID()}-${"identifier".repeat(9)}`;

  const content = await page.request.post("/api/pages", {
    headers: { origin },
    data: {
      type: "PAGE",
      status: "DRAFT",
      slug,
      title,
      tagIds: [],
    },
  });
  expect(content.status()).toBe(201);
  const record = ContentRecordSchema.parse(await content.json());

  try {
    await scenario({ record, slug, title });
  } finally {
    const cleanup = await page.request.delete(`/api/pages/${record.id}`, {
      headers: { origin },
    });
    expect(cleanup.ok()).toBe(true);
  }
}
