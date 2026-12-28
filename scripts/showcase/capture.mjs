// Captures product screenshots from a running local stack that already holds the showcase content.
// It is a separate workflow from the E2E suites: it asserts nothing, it only records what the application shows.
// Screenshots go to an ignored folder. The active Appearance template is changed only for the public captures and
// is restored in a finally block, even when a capture fails.
//
// Usage (after seed.mjs, with the Web and Admin servers running):
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/showcase/capture.mjs
// Origins default to the development ports (Web 49100, Admin 49101). Pass --web-origin, --admin-origin and
// --screenshot-dir to capture the disposable stack instead. Pass --only with comma-separated shot names to
// refresh a subset; the other captures in the folder are kept unchanged.

import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import { assertLocalShowcaseTarget, optionValue } from "./target.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const webOrigin = optionValue(
  process.argv,
  "--web-origin",
  "http://localhost:49100",
);
const adminOrigin = optionValue(
  process.argv,
  "--admin-origin",
  "http://localhost:49101",
);
const outputDir = path.resolve(
  optionValue(
    process.argv,
    "--screenshot-dir",
    path.join(here, "../../.notes/showcase-screenshots"),
  ),
);

const onlyNames = new Set(
  optionValue(process.argv, "--only", "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean),
);
const matchedNames = new Set();

const viewports = {
  desktop: { width: 1440, height: 1000 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};

// Development overlays are hidden so the captures show the application only.
const hideDevelopmentChrome = `
  nextjs-portal, [data-nextjs-toast], [data-nextjs-dev-tools-button], #__next-build-watcher { display: none !important; }
`;

try {
  assertLocalShowcaseTarget({
    environment: process.env,
    adminOrigin,
    requireSeedFlag: false,
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

main().catch((error) => {
  console.error(`Capture failed: ${error.message}`);
  process.exitCode = 1;
});

async function main() {
  const adminEmail = requireEnvironment("ADMIN_EMAIL");
  const adminPassword = requireEnvironment("ADMIN_PASSWORD");

  await mkdir(outputDir, { recursive: true });
  const browser = await chromium.launch();
  const captured = [];
  const failed = [];

  try {
    const context = await browser.newContext({
      viewport: viewports.desktop,
      colorScheme: "light",
      locale: "en-US",
    });

    await signInToAdmin(context, adminEmail, adminPassword);
    const ids = await resolveContentIds(context.request);

    for (const template of ["minimal", "magazine"]) {
      const shots = selectShots(publicShots(template, ids));

      if (shots.length > 0) {
        await withTemplate(context.request, template, () =>
          runShots(context, captured, failed, shots),
        );
      }
    }

    await runShots(context, captured, failed, selectShots(adminShots(ids)));

    const anonymous = await browser.newContext({
      viewport: viewports.desktop,
      locale: "en-US",
    });

    await runShots(
      anonymous,
      captured,
      failed,
      selectShots([
        {
          name: "admin-login",
          viewport: "desktop",
          url: `${adminOrigin}/auth/sign-in`,
        },
      ]),
    );
    await anonymous.close();
    await context.close();
  } finally {
    await browser.close();
  }

  const unmatched = [...onlyNames].filter((name) => !matchedNames.has(name));

  if (unmatched.length > 0) {
    throw new Error(`Unknown shot names in --only: ${unmatched.join(", ")}`);
  }

  console.log(
    `Captured ${captured.length} screenshots in ${path.relative(process.cwd(), outputDir)}.`,
  );

  if (failed.length > 0) {
    console.log(`Not captured (${failed.length}):`);

    for (const entry of failed) {
      console.log(`  ${entry}`);
    }

    process.exitCode = 1;
  }
}

function requireEnvironment(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is required to sign in to the Admin for capture.`);
  }

  return value;
}

async function signInToAdmin(context, email, password) {
  const page = await context.newPage();

  await page.goto(`${adminOrigin}/auth/sign-in`);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/admin$/, { timeout: 60_000 });
  await page.close();
}

// Record IDs for the Admin routes. Slugs are fixed by the showcase dataset.
async function resolveContentIds(request) {
  const headers = { origin: adminOrigin };
  const ids = {};

  for (const endpoint of ["/api/post?limit=100", "/api/pages?limit=100"]) {
    const body = await (
      await request.get(`${adminOrigin}${endpoint}`, { headers })
    ).json();

    for (const item of body.items ?? []) {
      ids[item.slug] = item.id;
    }
  }

  // The Media Library shows only the direct children of the folder it opens, so the capture opens the
  // Photography folder under NextPress, where the showcase photographs are filed.
  const root = await findFolder(request, null, "NextPress");

  const photography = root
    ? await findFolder(request, root.id, "Photography")
    : null;

  ids["folder:Photography"] = photography?.id ?? null;

  return ids;
}

async function findFolder(request, parentId, name) {
  const params = new URLSearchParams({ limit: "100" });

  if (parentId) {
    params.set("parentId", parentId);
  }

  const body = await (
    await request.get(`${adminOrigin}/api/media/folders?${params}`, {
      headers: { origin: adminOrigin },
    })
  ).json();

  return (body.items ?? []).find((folder) => folder.name === name) ?? null;
}

// Keeps the shots named by --only (all shots when the flag is absent) and records which names matched.
function selectShots(shots) {
  if (onlyNames.size === 0) {
    return shots;
  }

  const selected = shots.filter((shot) => onlyNames.has(shot.name));

  for (const shot of selected) {
    matchedNames.add(shot.name);
  }

  return selected;
}

// Runs the shots one after another on a single page. A failed shot is recorded and the rest still run.
async function runShots(context, captured, failed, shots) {
  const page = await context.newPage();

  try {
    for (const shot of shots) {
      try {
        await page.setViewportSize(viewports[shot.viewport]);
        await page.goto(shot.url, { waitUntil: "domcontentloaded" });
        await page
          .waitForLoadState("networkidle", { timeout: 60_000 })
          .catch(() => undefined);

        if (shot.prepare) {
          await shot.prepare(page);
        }

        await settle(page);
        await write(page, shot.name);
        captured.push(shot.name);
      } catch (error) {
        failed.push(`${shot.name}: ${error.message.split("\n")[0]}`);
      }
    }
  } finally {
    await page.close();
  }
}

// Waits until fonts and images have loaded, so a capture never shows a placeholder. Lazy images load only when
// they approach the viewport, so the page is scrolled once first. An image that never settles is given up after
// a bounded wait, because an unbounded wait stalls the whole capture run.
async function settle(page) {
  await page.addStyleTag({ content: hideDevelopmentChrome });
  await page.evaluate(async () => {
    const height = globalThis.document.body.scrollHeight;

    for (let y = 0; y < height; y += 600) {
      globalThis.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    globalThis.scrollTo(0, 0);
    await globalThis.document.fonts.ready;
    await Promise.all(
      [...globalThis.document.images].map((image) =>
        image.complete
          ? undefined
          : new Promise((resolve) => {
              const done = () => resolve();

              image.addEventListener("load", done, { once: true });
              image.addEventListener("error", done, { once: true });
              setTimeout(done, 10_000);
            }),
      ),
    );
  });
}

async function write(page, name) {
  const png = await page.screenshot({ type: "png", animations: "disabled" });

  await sharp(png)
    .webp({ quality: 88 })
    .toFile(path.join(outputDir, `${name}.webp`));
}

// Changes the active template for the duration of a callback and restores the previous one afterwards.
async function withTemplate(request, template, callback) {
  const headers = { origin: adminOrigin, "content-type": "application/json" };
  const current = await (
    await request.get(`${adminOrigin}/api/admin/settings/appearance`, {
      headers,
    })
  ).json();
  const settings = {
    templateSettings: current.templateSettings ?? {},
    colorMode: current.colorMode ?? "light",
  };

  let failure = null;
  let result;

  try {
    const changed = await request.put(
      `${adminOrigin}/api/admin/settings/appearance`,
      {
        headers,
        data: { ...settings, websiteTemplate: template },
      },
    );

    if (!changed.ok()) {
      throw new Error(
        `Could not switch the Appearance template to ${template}`,
      );
    }

    result = await callback();
  } catch (error) {
    failure = error;
  }

  // The restore runs even after a failed capture. A failed restore is reported as well, so it is never silent.
  const restored = await request.put(
    `${adminOrigin}/api/admin/settings/appearance`,
    {
      headers,
      data: { ...settings, websiteTemplate: current.websiteTemplate },
    },
  );

  if (!restored.ok()) {
    throw new Error(
      `Could not restore the Appearance template to ${current.websiteTemplate}`,
    );
  }

  if (failure) {
    throw failure;
  }

  return result;
}

function publicShots(template, ids) {
  const web = (name, viewport, route, prepare) => ({
    name: `${template}-${name}`,
    viewport,
    url: `${webOrigin}${route}`,
    prepare,
  });
  const article = ids["one-cms-two-looks"]
    ? "/posts/one-cms-two-looks"
    : "/posts";

  return [
    web("homepage-desktop", "desktop", "/"),
    web("homepage-tablet", "tablet", "/"),
    web("homepage-mobile", "mobile", "/"),
    web("article-desktop", "desktop", article),
    web("article-mobile", "mobile", article),
    web("gallery-desktop", "desktop", "/media-gallery"),
    web("gallery-mobile", "mobile", "/media-gallery"),
    web("gallery-lightbox", "desktop", "/media-gallery", async (page) => {
      await page.locator("main img").first().click();
      await page.waitForTimeout(400);
    }),
    web("embed-desktop", "desktop", "/video-and-social"),
  ];
}

function adminShots(ids) {
  const admin = (name, route, prepare) => ({
    name,
    viewport: "desktop",
    url: `${adminOrigin}${route}`,
    prepare,
  });

  const scrollToHeading = (heading) => async (page) => {
    await page
      .getByRole("heading", { name: heading, exact: true })
      .scrollIntoViewIfNeeded();
  };

  return [
    admin("admin-dashboard", "/admin"),
    admin("admin-posts", "/admin/posts"),
    admin("admin-pages", "/admin/pages"),
    admin(
      "admin-post-editor",
      `/admin/posts/${ids["a-modern-editing-experience"]}`,
    ),
    admin("admin-page-editor", `/admin/pages/${ids.features}`),
    admin("admin-homepage-editor", "/admin/homepage"),
    admin(
      "admin-media-library",
      ids["folder:Photography"]
        ? `/admin/media?folderId=${ids["folder:Photography"]}`
        : "/admin/media",
    ),
    admin("admin-gallery-editing", `/admin/pages/${ids["media-gallery"]}`),
    admin(
      "admin-revision-history",
      `/admin/posts/${ids["working-with-content-revisions"]}/revisions`,
    ),
    admin("admin-settings", "/admin/settings"),
    admin(
      "admin-appearance-settings",
      "/admin/settings",
      scrollToHeading("Website appearance"),
    ),
    admin(
      "admin-seo-discovery",
      "/admin/settings",
      scrollToHeading("SEO & Discovery"),
    ),
    admin("admin-menus", "/admin/settings/menus"),
    admin("admin-taxonomy", "/admin/taxonomy"),
  ];
}
