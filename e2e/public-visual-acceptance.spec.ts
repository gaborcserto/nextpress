import {
  ContentRecordSchema,
  EditorialPageSchema,
  HomepageSelectionSchema,
} from "@nextpress/shared/api-contracts";
import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { OAUTH_PROVIDERS } from "@nextpress/shared/oauth-providers";
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { adminPassword, currentAdminEmail } from "./admin-session";
import {
  acceptanceGalleryImages,
  acceptanceGalleryIntro,
  acceptanceImages,
  acceptancePng,
  acceptancePosts,
  acceptanceTags,
} from "./public-acceptance-fixtures";

/**
 * Visual acceptance over representative content. It seeds the disposable E2E
 * database through the public admin API, then captures every public page type
 * for both templates, both colour modes and the six acceptance widths.
 *
 * Screenshots go to .notes/public-template-replacement/screenshots/acceptance
 * (ignored by Git). Each capture also asserts that the page has no horizontal overflow.
 */

const origin = "http://localhost:49201";
const web = "http://localhost:49200";
const password = adminPassword;
const headers = { origin, "content-type": "application/json" };
const outputDirectory = path.resolve(
  ".notes",
  "public-template-replacement",
  "screenshots",
  "acceptance",
);
const widths = [360, 390, 768, 1024, 1280, 1440];

const templateSettings = {
  minimal: { accent: "burnt-orange", showSidebar: true },
  magazine: {
    accent: "blue",
    showSidebar: true,
  },
} as const;

type Template = keyof typeof templateSettings;

const routes = [
  { name: "home", path: "/en/" },
  { name: "posts", path: "/en/posts" },
  { name: "article", path: "/en/posts/acceptance-long-title-article" },
  { name: "gallery", path: "/en/pages/acceptance-gallery" },
  { name: "page", path: "/en/pages/acceptance-about" },
  { name: "search", path: "/en/search?q=content" },
  { name: "search-empty", path: "/en/search?q=zzzz-no-match" },
  { name: "tags", path: "/en/tags" },
  { name: "category", path: "/en/categories/acceptance-design" },
  { name: "missing", path: "/en/this-page-does-not-exist" },
] as const;

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  // Firefox and WebKit can fill and submit before the dev-server form is hydrated, and hydration
  // then clears the fields. Fill and submit inside the retry so each attempt starts from a hydrated form.
  await expect(async () => {
    await page.getByLabel("Email", { exact: true }).fill(currentAdminEmail());
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
}

async function setFeaturedLayout(page: Page, layout: "balanced" | "briefs") {
  const selectionResponse = await page.request.get(
    "/api/pages?select=homepage",
  );
  expect(selectionResponse.status()).toBe(200);
  let id = HomepageSelectionSchema.parse(await selectionResponse.json()).id;

  if (!id) {
    const created = await page.request.post("/api/pages", {
      headers,
      data: {
        type: "PAGE",
        status: "DRAFT",
        layout: "HOME",
        slug: "acceptance-home",
        title: "Home",
        tagIds: [],
      },
    });
    expect(created.status()).toBe(201);
    id = ContentRecordSchema.parse(await created.json()).id;
  }

  const detail = await page.request.get(`/api/pages/${id}`);
  expect(detail.status()).toBe(200);
  const current = EditorialPageSchema.parse((await detail.json()).item);
  const composition = current.homepageComposition ?? DEFAULT_HOMEPAGE_SETTINGS;

  const saved = await page.request.put(`/api/pages/${id}`, {
    headers,
    data: {
      expectedVersion: current.workingVersion,
      status: "PUBLISHED",
      homepageComposition: {
        ...composition,
        featured: { ...composition.featured, layout },
      },
    },
  });
  expect(saved.status(), `set featured layout ${layout}`).toBe(200);
}

function richDocument(blocks: unknown[]) {
  return JSON.stringify({ version: 1, blocks });
}

function paragraphBlock(text: string) {
  return { type: "paragraph", children: [{ text }] };
}

function postContent(
  post: (typeof acceptancePosts)[number],
  imageIds: Record<string, string>,
) {
  const blocks: unknown[] = post.body.map(paragraphBlock);

  if (post.heading) {
    blocks.push({
      type: "heading",
      level: 2,
      children: [{ text: post.heading }],
    });
  }

  if (post.quote) {
    blocks.push({ type: "blockquote", children: [{ text: post.quote }] });
  }

  if (post.list.length) {
    blocks.push({
      type: "bulleted-list",
      children: post.list.map((item) => ({
        type: "list-item",
        children: [{ text: item }],
      })),
    });
  }

  if (post.slug === "acceptance-long-title-article") {
    blocks.push({
      type: "image",
      mediaId: imageIds.square,
      alt: "Square geometric tile",
      width: 800,
      height: 800,
      children: [{ text: "" }],
    });
  }

  return richDocument(blocks);
}

test.describe.serial("@visual public visual acceptance", () => {
  test("seeds representative publication content", async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page);

    const settings = await page.request.put("/api/admin/settings", {
      headers,
      data: {
        siteName: "Acceptance publication",
        siteDescription: "Representative public content for visual acceptance",
        siteUrl: web,
        ogImageUrl: "",
        defaultUserRole: "SUBSCRIBER",
        postListingMode: "PAGINATION",
        postsPerPage: 4,
        oauthProviders: OAUTH_PROVIDERS.map((provider) => ({
          provider,
          enabled: false,
          clientId: "",
        })),
      },
    });
    expect(settings.status()).toBe(200);

    const categories = JSON.parse(
      execFileSync(
        process.execPath,
        [
          "node_modules/tsx/dist/cli.mjs",
          "e2e/public-acceptance-fixtures.ts",
          "categories",
        ],
        { encoding: "utf8", env: process.env },
      )
        .trim()
        .split("\n")
        .at(-1) ?? "{}",
    ) as Record<string, string>;

    const tags: Record<string, string> = {};

    for (const name of acceptanceTags) {
      const response = await page.request.post("/api/tags", {
        headers,
        data: { name },
      });
      expect(response.status()).toBe(201);
      tags[name] = ((await response.json()) as { id: string }).id;
    }

    const images: Record<string, string> = {};

    for (const image of acceptanceImages) {
      const response = await page.request.post("/api/media", {
        headers,
        data: {
          data: acceptancePng(image.width, image.height, image.hue).toString(
            "base64",
          ),
          mime: "image/png",
          alt: image.alt,
        },
      });
      expect(response.status()).toBe(201);
      images[image.key] = ((await response.json()) as { id: string }).id;
    }

    for (const [index, post] of acceptancePosts.entries()) {
      const response = await page.request.post("/api/post", {
        headers,
        data: {
          type: "POST",
          status: "PUBLISHED",
          slug: post.slug,
          title: post.title,
          excerpt: richDocument([paragraphBlock(post.summary || post.title)]),
          content: postContent(post, images),
          coverId: post.cover ? images[post.cover] : null,
          tagIds: post.tags.map((tag) => tags[tag]),
          publishedAt: new Date(
            Date.UTC(2026, 5, 30) - index * 86_400_000,
          ).toISOString(),
        },
      });
      expect(response.status(), post.slug).toBe(201);
    }

    // Categories are page-taxonomy rows, linked after the posts exist.
    const linked = execFileSync(
      process.execPath,
      [
        "node_modules/tsx/dist/cli.mjs",
        "e2e/public-acceptance-fixtures.ts",
        "link",
        JSON.stringify(
          Object.fromEntries(
            acceptancePosts.map((post) => [post.slug, post.category]),
          ),
        ),
      ],
      { encoding: "utf8", env: process.env },
    )
      .trim()
      .split("\n")
      .at(-1);
    expect(JSON.parse(linked ?? "{}")).toEqual({
      linked: acceptancePosts.length,
    });

    const gallery = await page.request.post("/api/pages", {
      headers,
      data: {
        type: "PAGE",
        status: "PUBLISHED",
        layout: "GALLERY",
        slug: "acceptance-gallery",
        title: "Acceptance gallery",
        excerpt: richDocument([
          paragraphBlock("Mixed proportions in one masonry block."),
        ]),
        content: richDocument([paragraphBlock(acceptanceGalleryIntro)]),
        galleryIds: acceptanceGalleryImages.map((key) => images[key]),
        tagIds: [],
      },
    });
    expect(gallery.status()).toBe(201);

    const about = await page.request.post("/api/pages", {
      headers,
      data: {
        type: "PAGE",
        status: "PUBLISHED",
        layout: "STANDARD",
        slug: "acceptance-about",
        title: "About acceptance publication",
        excerpt: richDocument([
          paragraphBlock("A standard page with formatted content."),
        ]),
        content: richDocument([
          paragraphBlock("A standard page for the content of the publication."),
          {
            type: "heading",
            level: 2,
            children: [{ text: "Editorial principles" }],
          },
          paragraphBlock(
            "Content keeps its structure from draft to publication.",
          ),
        ]),
        tagIds: [],
      },
    });
    expect(about.status()).toBe(201);

    mkdirSync(outputDirectory, { recursive: true });
    writeFileSync(
      path.join(outputDirectory, "seeded-content.json"),
      JSON.stringify(
        {
          categories,
          tags,
          images,
          posts: acceptancePosts.map((post) => post.slug),
        },
        null,
        2,
      ),
    );
  });

  test("captures every public page type in both templates @cross-browser", async ({
    page,
    browserName,
  }) => {
    test.setTimeout(600_000);
    await signIn(page);
    const tagResponse = await page.request.get("/api/tags?query=Typography");
    expect(tagResponse.status()).toBe(200);
    const tagList = (await tagResponse.json()) as {
      name: string;
      slug: string;
    }[];
    const tagSlug = tagList.find((tag) => tag.name === "Typography")?.slug;
    expect(tagSlug, "seeded Typography tag").toBeTruthy();
    const captureRoutes = [
      ...routes,
      { name: "tag", path: `/en/tags/${tagSlug}` },
    ];
    const summary: { name: string; overflow: boolean }[] = [];

    for (const template of Object.keys(templateSettings) as Template[]) {
      const response = await page.request.put(
        "/api/admin/settings/appearance",
        {
          headers,
          data: {
            websiteTemplate: template,
            colorMode: "system",
            templateSettings: templateSettings,
          },
        },
      );
      expect(response.status(), `set ${template}`).toBe(200);

      for (const mode of ["light", "dark"] as const) {
        await page
          .context()
          .addCookies([{ name: "np-color-mode", value: mode, url: web }]);

        for (const width of widths) {
          for (const route of captureRoutes) {
            const essential =
              route.name === "home" || [390, 1440].includes(width);

            if (!essential) {
              continue;
            }

            await page.setViewportSize({ width, height: 900 });
            const response = await page.goto(web + route.path, {
              waitUntil: "networkidle",
              timeout: 120_000,
            });
            expect(response?.status(), route.path).toBe(
              route.name === "missing" ? 404 : 200,
            );
            await page.evaluate(() => document.fonts.ready);
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth > window.innerWidth,
            );

            const offenders = overflow
              ? await page.evaluate(() =>
                  Array.from(document.querySelectorAll("body *"))
                    .map((element) => ({
                      tag: element.tagName.toLowerCase(),
                      className: String(element.className).slice(0, 80),
                      right: Math.round(element.getBoundingClientRect().right),
                      text: (element.textContent ?? "").trim().slice(0, 60),
                    }))
                    .filter((item) => item.right > innerWidth + 1)
                    .slice(0, 12),
                )
              : [];
            const name = `${browserName}-${template}-${mode}-${route.name}-${width}`;
            await page.screenshot({
              path: path.join(outputDirectory, `${name}.png`),
              fullPage: true,
            });
            summary.push({ name, overflow });
            // Asserting the offender list makes the failure name the components that overflow.
            expect(offenders, `horizontal overflow in ${name}`).toEqual([]);
          }
        }
      }
    }

    writeFileSync(
      path.join(outputDirectory, `summary-${browserName}.json`),
      JSON.stringify(summary, null, 2),
    );
  });
  test("captures Magazine featured layouts, expanded search and pagination @cross-browser", async ({
    page,
    browserName,
  }) => {
    test.setTimeout(600_000);
    await signIn(page);
    const outputs: string[] = [];

    for (const layout of ["balanced", "briefs"] as const) {
      await setFeaturedLayout(page, layout);
      const response = await page.request.put(
        "/api/admin/settings/appearance",
        {
          headers,
          data: {
            websiteTemplate: "magazine",
            colorMode: "system",
            templateSettings,
          },
        },
      );
      expect(response.status(), `set ${layout}`).toBe(200);

      for (const width of [390, 1440]) {
        await page
          .context()
          .addCookies([{ name: "np-color-mode", value: "light", url: web }]);
        await page.setViewportSize({ width, height: 900 });
        expect(
          (
            await page.goto(`${web}/en/`, {
              waitUntil: "networkidle",
              timeout: 120_000,
            })
          )?.status(),
        ).toBe(200);
        const name = `${browserName}-magazine-featured-${layout}-${width}`;
        await page.screenshot({
          path: path.join(outputDirectory, `${name}.png`),
          fullPage: true,
        });
        outputs.push(name);
      }
    }

    // Expanded search panel on desktop and phone, with a results page and its pagination.
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${web}/en/posts`, {
        waitUntil: "networkidle",
        timeout: 120_000,
      });
      // The trigger can be clicked before its handler is attached on a freshly loaded page; retry the open.
      await expect(async () => {
        await page
          .getByRole("button", { name: "Search", exact: true })
          .first()
          .click();
        await expect(
          page.getByRole("searchbox", { name: "Search", exact: true }).first(),
        ).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      const panel = `${browserName}-magazine-search-open-${width}`;
      await page.screenshot({
        path: path.join(outputDirectory, `${panel}.png`),
      });
      outputs.push(panel);

      await page.goto(`${web}/en/posts?page=2`, {
        waitUntil: "networkidle",
        timeout: 120_000,
      });
      const pagination = `${browserName}-magazine-posts-page-2-${width}`;
      await page.screenshot({
        path: path.join(outputDirectory, `${pagination}.png`),
        fullPage: true,
      });
      outputs.push(pagination);
    }

    writeFileSync(
      path.join(outputDirectory, `layouts-${browserName}.json`),
      JSON.stringify(outputs, null, 2),
    );
  });
});
