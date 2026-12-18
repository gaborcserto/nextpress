import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

const screenshotDirectory = ".notes/admin-redesign/final/acceptance";
const widths = [1440, 768, 390];

async function signIn(page: Page) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.invalid");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Disposable browser passphrase 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function waitForHydration(page: Page) {
  const trigger = page.getByRole("button", { name: /^(Theme:|Téma:)/ });
  await expect
    .poll(async () => {
      if ((await trigger.getAttribute("aria-expanded")) === "true") {
        return true;
      }

      await trigger.press("ArrowDown");

      return (await trigger.getAttribute("aria-expanded")) === "true";
    })
    .toBe(true);
  await page.keyboard.press("Escape");
}

async function setTheme(page: Page, option: "Light" | "Dark") {
  const trigger = page.getByRole("button", { name: /^Theme:/ });
  const choice = page.getByRole("menuitemradio", { name: option, exact: true });
  await trigger.click();

  if (!(await choice.isVisible())) {
    await trigger.click();
  }

  await choice.click();
}

async function setLocale(page: Page, locale: "en" | "hu") {
  const current = locale === "hu" ? "Magyar" : "English";
  await page
    .getByRole("button", { name: /^(Admin language:|Admin nyelve:)/ })
    .click();
  await page.getByRole("menuitemradio", { name: current, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(overflow, `page overflow at ${page.url()}`).toBeLessThanOrEqual(1);
}

async function capture(page: Page, name: string) {
  await expect(page.locator(".admin-list-loading")).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: /^(Loading|Betöltés)/ }),
  ).toHaveCount(0);
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({
    path: `${screenshotDirectory}/${name}.png`,
    fullPage: true,
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
}

async function postsSystemPagePath(page: Page) {
  const slug = `posts-${randomUUID().slice(0, 8)}`;
  const response = await page.request.post("/api/pages", {
    headers: {
      origin: "http://localhost:49201",
      "content-type": "application/json",
    },
    data: {
      type: "PAGE",
      status: "PUBLISHED",
      slug,
      title: "Posts",
      layout: "POSTS",
      tagIds: [],
    },
  });
  expect(response.status()).toBe(201);
  const { id } = ContentRecordSchema.parse(await response.json());

  return `/admin/pages/${id}`;
}

test("redesigned Admin screens render at desktop, tablet and phone widths in both themes", async ({
  page,
}) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const postsPage = await postsSystemPagePath(page);

  const screens = [
    { name: "dashboard", path: "/admin", heading: /^(Good|Welcome)/ },
    { name: "posts-list", path: "/admin/posts", heading: "Posts" },
    { name: "pages-list", path: "/admin/pages", heading: "Pages" },
    {
      name: "post-editor",
      path: "/admin/posts/dev-seed-post-quick-note",
      heading: "Edit Post",
    },
    {
      name: "page-editor",
      path: "/admin/pages/dev-seed-page-style-guide",
      heading: "Edit Page",
    },
    {
      name: "system-page-editor",
      path: postsPage,
      heading: "Edit Page",
    },
    { name: "taxonomy", path: "/admin/taxonomy", heading: "Taxonomy" },
    { name: "media-library", path: "/admin/media", heading: "Media Library" },
  ];

  for (const theme of ["Light", "Dark"] as const) {
    await setTheme(page, theme);

    for (const width of widths) {
      for (const screen of screens) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(screen.path);
        await expect(
          page.getByRole("heading", { level: 1, name: screen.heading }),
        ).toBeVisible();
        await waitForHydration(page);
        await expectNoOverflow(page);
        await capture(
          page,
          `${screen.name}-${width}-${theme.toLowerCase()}-en`,
        );
      }
    }
  }
});

test("Hungarian Admin renders the Dashboard and Posts list with the same layout rules", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await waitForHydration(page);
  await setLocale(page, "hu");

  for (const width of widths) {
    for (const path of ["/admin", "/admin/posts"]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "hu");
      await waitForHydration(page);
      await expectNoOverflow(page);
      await capture(
        page,
        `${path === "/admin" ? "dashboard" : "posts-list"}-${width}-light-hu`,
      );
    }
  }

  await setLocale(page, "en");
});

test("the editor media picker opens from the cover field and fits the viewport", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/posts/new");
    const themeTrigger = page.getByRole("button", { name: /^Theme:/ });
    await expect
      .poll(async () => {
        await themeTrigger.press("ArrowDown");

        return themeTrigger.getAttribute("aria-expanded");
      })
      .toBe("true");
    await page.keyboard.press("Escape");
    await page
      .getByRole("group", { name: "Cover image" })
      .getByRole("button", { name: "Choose from library" })
      .click();
    const picker = page.getByRole("dialog", {
      name: "Select from Media Library",
    });
    await expect(picker).toBeVisible();

    const box = await picker.boundingBox();

    if (!box) {
      throw new Error("Media picker should have measurable bounds");
    }

    const viewport = page.viewportSize();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
    await capture(page, `media-picker-${width}-light-en`);

    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
  }
});
