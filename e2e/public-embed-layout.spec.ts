import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { serializeRichContent } from "@nextpress/shared/content";
import { parseEmbedUrl, type EmbedReference } from "@nextpress/shared/embeds";
import { expect, test, type Page, type Request } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";

const adminOrigin = "http://localhost:49201";
const publicOrigin = "http://localhost:49200";
const widths = [320, 390, 768, 1024, 1280, 1440] as const;
const screenshotDirectory = path.resolve(
  ".notes",
  "embed-completion",
  "screenshots",
);

// Canonical public addresses for every provider kind the layout must contain.
const embedUrls = [
  "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "https://www.youtube.com/shorts/aaaaaaaaaaa",
  "https://vimeo.com/76979871",
  "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  "https://soundcloud.com/forss/flickermood",
  "https://www.tiktok.com/@scout2015/video/6718335390845095686",
  "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/",
  "https://bsky.app/profile/did:plc:4dtbz2ivhp5app3sbntcccxc/post/3n5bsz26p2h22",
  "https://www.instagram.com/p/CxYz_12ab/",
  `https://www.facebook.com/nasa/posts/pfbid${"A".repeat(110)}`,
  "https://x.com/NASA/status/1234567890123456789",
];

// Each provider's frame host, served by the deterministic mock below. No real provider is contacted.
const providerHosts = [
  "www.youtube-nocookie.com",
  "player.vimeo.com",
  "open.spotify.com",
  "w.soundcloud.com",
  "www.tiktok.com",
  "embed.bsky.app",
];

const mockPlayer = `<!doctype html><html><body style="margin:0;height:100%;background:#2b2b2b;color:#fff;font:16px sans-serif;display:flex;align-items:center;justify-content:center"><p>mock provider player</p></body></html>`;
const mockUnavailable = `<!doctype html><html><body><p>Unavailable content</p></body></html>`;

async function signIn(page: Page) {
  await page.goto(`${adminOrigin}/auth/sign-in`);
  await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
}

/** Builds one stored block per URL through the shared parser, so fixtures use canonical references only. */
function embedBlocks(urls: string[]) {
  return urls.map((url) => {
    const parsed = parseEmbedUrl(url);

    if (!parsed.ok) {
      throw new Error(`Fixture URL ${url} is not supported: ${parsed.error}`);
    }

    const { provider, kind, contentId } = parsed.embed as EmbedReference;

    return {
      type: "embed" as const,
      provider,
      kind,
      url: parsed.embed.url,
      contentId,
      children: [{ text: "" as const }] as [{ text: "" }],
    };
  });
}

function articleDocument(nonce: string) {
  return serializeRichContent([
    {
      type: "paragraph",
      children: [
        {
          text: `Embed layout fixture ${nonce}. Intro text before the embeds.`,
        },
      ],
    },
    ...embedBlocks(embedUrls.slice(0, 6)),
    {
      type: "paragraph",
      children: [
        { text: "Text between the first and second group of embeds." },
      ],
    },
    ...embedBlocks(embedUrls.slice(6)),
    {
      type: "paragraph",
      children: [{ text: "Closing paragraph after the last embed." }],
    },
  ]);
}

/**
 * Geometry of the article column. Measured in the browser so the assertions cover the rendered
 * layout, not the markup: document overflow, each embed inside its column, sibling overlap, and
 * the sidebar's position relative to the article.
 */
function measureLayout() {
  const viewport = window.innerWidth;
  const article =
    document.querySelector("article") ?? document.querySelector("main");
  const articleBox = article?.getBoundingClientRect();
  const aside = document.querySelector("aside");
  const asideBox = aside?.getBoundingClientRect();
  const embeds = Array.from(
    document.querySelectorAll<HTMLElement>("[data-provider]"),
  ).map((element) => {
    const box = element.getBoundingClientRect();
    const column = element.parentElement?.getBoundingClientRect();
    const siblings = [
      element.previousElementSibling,
      element.nextElementSibling,
    ]
      .filter((sibling): sibling is Element => sibling !== null)
      .filter((sibling) => {
        const other = sibling.getBoundingClientRect();

        return (
          other.width > 0 &&
          other.height > 0 &&
          other.left < box.right &&
          other.right > box.left &&
          other.top < box.bottom &&
          other.bottom > box.top
        );
      });
    const frame = element.querySelector("iframe");

    return {
      provider: element.dataset.provider ?? "",
      visible: box.width > 0 && box.height > 0,
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      width: box.width,
      height: box.height,
      columnLeft: column?.left ?? 0,
      columnRight: column?.right ?? 0,
      frameWidth: frame?.getBoundingClientRect().width ?? 0,
      frameHeight: frame?.getBoundingClientRect().height ?? 0,
      overlappingSiblings: siblings.length,
    };
  });
  const overflowingDescendants = article
    ? Array.from(article.querySelectorAll<HTMLElement>("*"))
        .map((element) => ({ element, box: element.getBoundingClientRect() }))
        .filter(
          ({ element, box }) =>
            box.width > 0 &&
            articleBox &&
            box.right > articleBox.right + 0.5 &&
            // The related-stories block is a deliberate Magazine bleed wider than its 720px column
            // (MagazineArticle.module.css). Its viewport containment is still asserted.
            !element.closest("section[class*='more']"),
        )
        .map(
          ({ element }) =>
            element.tagName.toLowerCase() +
            "." +
            String(element.className).slice(0, 60),
        )
        .slice(0, 10)
    : [];

  // The body column is the element the embeds sit in; the sidebar must not overlap it.
  const firstEmbed = document.querySelector<HTMLElement>("[data-provider]");
  const columnBox = firstEmbed?.parentElement?.getBoundingClientRect();

  return {
    viewport,
    column: columnBox
      ? {
          left: columnBox.left,
          right: columnBox.right,
          top: columnBox.top,
          bottom: columnBox.bottom,
          width: columnBox.width,
        }
      : null,
    documentWidth: document.documentElement.scrollWidth,
    article: articleBox
      ? {
          left: articleBox.left,
          right: articleBox.right,
          top: articleBox.top,
          bottom: articleBox.bottom,
          width: articleBox.width,
        }
      : null,
    aside:
      asideBox && asideBox.width > 0
        ? {
            left: asideBox.left,
            right: asideBox.right,
            top: asideBox.top,
            bottom: asideBox.bottom,
            width: asideBox.width,
          }
        : null,
    embeds,
    overflowingDescendants,
  };
}

type Layout = ReturnType<typeof measureLayout>;

/** Expectations that must hold at every width, template, colour mode and sidebar state. */
function expectContained(layout: Layout, context: string) {
  expect(
    layout.documentWidth,
    `${context}: document overflow`,
  ).toBeLessThanOrEqual(layout.viewport);
  expect(layout.overflowingDescendants, `${context}: article overflow`).toEqual(
    [],
  );

  if (layout.article) {
    expect(
      layout.article.right,
      `${context}: article exceeds viewport`,
    ).toBeLessThanOrEqual(layout.viewport + 0.5);
  }

  for (const embed of layout.embeds) {
    if (!embed.visible) {
      continue;
    }

    const label = `${context}: ${embed.provider}`;
    expect(
      embed.left,
      `${label} starts before its column`,
    ).toBeGreaterThanOrEqual(embed.columnLeft - 0.5);
    expect(embed.right, `${label} overflows its column`).toBeLessThanOrEqual(
      embed.columnRight + 0.5,
    );
    expect(embed.right, `${label} overflows the viewport`).toBeLessThanOrEqual(
      layout.viewport + 0.5,
    );
    expect(
      embed.overlappingSiblings,
      `${label} overlaps adjacent content`,
    ).toBe(0);
    expect(
      embed.frameWidth,
      `${label} frame wider than its wrapper`,
    ).toBeLessThanOrEqual(embed.width + 0.5);
    expect(
      embed.frameHeight,
      `${label} frame taller than its wrapper`,
    ).toBeLessThanOrEqual(embed.height + 0.5);
  }

  if (layout.aside && layout.column) {
    // Side by side or stacked are both valid; overlapping the body column on both axes is not.
    const intersects =
      layout.aside.left < layout.column.right - 0.5 &&
      layout.aside.right > layout.column.left + 0.5 &&
      layout.aside.top < layout.column.bottom - 0.5 &&
      layout.aside.bottom > layout.column.top + 0.5;
    expect(
      intersects,
      `${context}: sidebar overlaps the body column ${JSON.stringify({ aside: layout.aside, column: layout.column })}`,
    ).toBe(false);
  }
}

/** Activates every rendered load control. Each click removes one control, so the first visible one is re-queried each time. */
async function activateVisibleEmbeds(page: Page) {
  const loaders = page
    .getByRole("button", { name: /^Load .* content$/ })
    .filter({ visible: true });

  const total = await loaders.count();

  for (let index = 0; index < total; index++) {
    await loaders.first().click();
  }

  return total;
}

function trackProviderRequests(page: Page) {
  const requests: string[] = [];

  const track = (request: Request) => {
    const host = new URL(request.url()).hostname;

    if (providerHosts.includes(host)) {
      requests.push(request.url());
    }
  };
  page.on("request", track);

  return requests;
}

async function mockProviders(
  page: Page,
  mode: "ok" | "abort" | "unavailable" = "ok",
) {
  for (const host of providerHosts) {
    await page.route(`https://${host}/**`, (route) => {
      if (mode === "abort") {
        return route.abort();
      }

      if (mode === "unavailable") {
        return route.fulfill({
          status: 404,
          contentType: "text/html",
          body: mockUnavailable,
        });
      }

      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: mockPlayer,
      });
    });
  }
}

test.describe("public embed containment", () => {
  let articleSlug = "";

  test.beforeAll(async ({ request }) => {
    const database = new URL(process.env.DATABASE_URL ?? "");

    if (
      database.hostname !== "localhost" ||
      database.port !== "55441" ||
      database.pathname !== "/nextpress_e2e"
    ) {
      throw new Error(
        "Embed layout fixtures require the disposable E2E database",
      );
    }

    const login = await request.post(`${adminOrigin}/api/auth/sign-in/email`, {
      headers: { origin: adminOrigin, "content-type": "application/json" },
      data: { email: currentAdminEmail(), password: adminPassword },
    });
    expect(login.status()).toBe(200);

    const fixtureId = randomUUID();
    articleSlug = `embed-layout-${fixtureId}`;
    const created = await request.post(`${adminOrigin}/api/post`, {
      headers: { origin: adminOrigin, "content-type": "application/json" },
      data: {
        type: "POST",
        status: "PUBLISHED",
        title: `Embed layout ${fixtureId}`,
        slug: articleSlug,
        tagIds: [],
        content: articleDocument(fixtureId),
      },
    });
    expect(created.status()).toBe(201);
    mkdirSync(screenshotDirectory, { recursive: true });
  });

  test.afterAll(async ({ request }) => {
    await request.put(`${adminOrigin}/api/admin/settings/appearance`, {
      headers: { origin: adminOrigin, "content-type": "application/json" },
      data: {
        websiteTemplate: DEFAULT_APPEARANCE.websiteTemplate,
        templateSettings: DEFAULT_APPEARANCE.templateSettings,
        colorMode: DEFAULT_APPEARANCE.colorMode,
      },
    });
  });

  for (const template of ["minimal", "magazine"] as const) {
    for (const colorMode of ["light", "dark"] as const) {
      for (const showSidebar of [true, false]) {
        test(`@functional ${template} ${colorMode} sidebar ${showSidebar ? "on" : "off"}: embeds stay in the column before and after provider activation`, async ({
          page,
        }) => {
          test.setTimeout(240_000);
          await signIn(page);
          const appearance = await page.request.put(
            `${adminOrigin}/api/admin/settings/appearance`,
            {
              headers: {
                origin: adminOrigin,
                "content-type": "application/json",
              },
              data: {
                websiteTemplate: template,
                colorMode,
                templateSettings: {
                  ...DEFAULT_APPEARANCE.templateSettings,
                  [template]: {
                    ...DEFAULT_APPEARANCE.templateSettings[template],
                    showSidebar,
                  },
                },
              },
            },
          );
          expect(appearance.status()).toBe(200);
          await mockProviders(page);
          const requestsBeforeActivation = trackProviderRequests(page);
          const context = `${template}/${colorMode}/sidebar-${showSidebar ? "on" : "off"}`;

          for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            requestsBeforeActivation.length = 0;
            expect(
              (
                await page.goto(`${publicOrigin}/en/posts/${articleSlug}`)
              )?.status(),
            ).toBe(200);
            await expect(page.getByRole("main")).toBeVisible();
            const loaders = page.getByRole("button", {
              name: /^Load .* content$/,
            });
            await expect(loaders.first()).toBeVisible();

            const before = await page.evaluate(measureLayout);
            expectContained(before, `${context} ${width}px before activation`);
            expect(
              requestsBeforeActivation,
              `${context} ${width}px requested a provider before activation`,
            ).toEqual([]);
            expect(await page.locator("[data-provider] iframe").count()).toBe(
              0,
            );
            const visibleLoaders = await activateVisibleEmbeds(page);
            await expect(page.locator("[data-provider] iframe")).toHaveCount(
              visibleLoaders,
            );
            await expect
              .poll(
                () =>
                  page
                    .frames()
                    .filter((frame) =>
                      providerHosts.some((host) => frame.url().includes(host)),
                    ).length,
              )
              .toBeGreaterThanOrEqual(visibleLoaders);

            const after = await page.evaluate(measureLayout);
            expectContained(after, `${context} ${width}px after activation`);

            // Activation must not change the wrappers: provider content is sized inside them.
            for (const [index, embed] of after.embeds.entries()) {
              const previous = before.embeds[index];

              if (!previous || !embed.visible) {
                continue;
              }

              expect(
                Math.abs(embed.height - previous.height),
                `${context} ${width}px ${embed.provider} height changed on activation`,
              ).toBeLessThan(0.5);
              expect(
                Math.abs(embed.width - previous.width),
                `${context} ${width}px ${embed.provider} width changed on activation`,
              ).toBeLessThan(0.5);
            }

            if (width === 390 || width === 1280) {
              await page.screenshot({
                path: path.join(
                  screenshotDirectory,
                  `${template}-${colorMode}-sidebar-${showSidebar ? "on" : "off"}-${width}.png`,
                ),
                fullPage: true,
              });
            }
          }

          // Viewport resizing after activation keeps every embed contained.
          for (const width of [1440, 1024, 768, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await expect
              .poll(() =>
                page.evaluate(() => document.documentElement.scrollWidth),
              )
              .toBeLessThanOrEqual(width);
            expectContained(
              await page.evaluate(measureLayout),
              `${context} resized to ${width}px`,
            );
          }
        });
      }
    }
  }

  test("@functional blocked and unavailable provider responses keep the column contained", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page);
    const appearance = await page.request.put(
      `${adminOrigin}/api/admin/settings/appearance`,
      {
        headers: { origin: adminOrigin, "content-type": "application/json" },
        data: {
          websiteTemplate: "minimal",
          colorMode: "light",
          templateSettings: DEFAULT_APPEARANCE.templateSettings,
        },
      },
    );
    expect(appearance.status()).toBe(200);

    for (const mode of ["abort", "unavailable"] as const) {
      await page.unrouteAll();
      await mockProviders(page, mode);
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(`${publicOrigin}/en/posts/${articleSlug}`);
      const visibleLoaders = await activateVisibleEmbeds(page);
      await expect(page.locator("[data-provider] iframe")).toHaveCount(
        visibleLoaders,
      );
      expectContained(
        await page.evaluate(measureLayout),
        `minimal blocked-or-unavailable (${mode})`,
      );
    }
  });

  test("@functional client-side navigation between embed pages keeps containment", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signIn(page);
    await mockProviders(page);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`${publicOrigin}/en/posts/${articleSlug}`);
    await expect(
      page.getByRole("button", { name: /^Load .* content$/ }).first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /^Load .* content$/ })
      .first()
      .click();
    await expect(page.locator("[data-provider] iframe").first()).toBeVisible();

    // At 390px the primary links sit behind the navigation toggle, as a reader would reach them.
    const toggle = page.getByRole("button", {
      name: "Open navigation",
      exact: true,
    });

    if (await toggle.isVisible()) {
      await toggle.click();
    }

    await page
      .getByRole("navigation", { name: "Primary", exact: true })
      .getByRole("link", { name: "Posts", exact: true })
      .click();
    await expect(page).toHaveURL(/\/posts/);
    // Return to the embed page through a link, a second client-side transition rather than history.
    await page.locator(`a[href$="/posts/${articleSlug}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/posts/${articleSlug}$`));
    await expect(
      page.getByRole("button", { name: /^Load .* content$/ }).first(),
    ).toBeVisible();
    expectContained(
      await page.evaluate(measureLayout),
      "client navigation round trip at 390px",
    );
  });
});
