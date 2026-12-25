import { DEFAULT_APPEARANCE } from "@nextpress/shared";
import { ContentRecordSchema } from "@nextpress/shared/api-contracts";
import { textDocument } from "@nextpress/shared/content";
import { RevisionListSchema } from "@nextpress/shared/revisions";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

import { signInAsAdmin } from "./admin-session";

// The public Web origin that SITE_URL names for this run; sitemap and feed addresses are absolute.
const publicOrigin = "http://localhost:49200";
const adminOrigin = "http://localhost:49201";
const adminHeaders = { origin: adminOrigin };

async function publicText(request: APIRequestContext, path: string) {
  return (await request.get(`${publicOrigin}${path}`)).text();
}

/** Reads the lastmod that the sitemap gives one canonical page address, or null when it is absent. */
function lastmodOf(sitemap: string, address: string) {
  const entry = sitemap.match(
    new RegExp(`<loc>${address}</loc>\\s*(?:<lastmod>([^<]+)</lastmod>)?`),
  );

  return entry ? (entry[1] ?? "") : null;
}

/** The page is shared by the serial tests, so the session is reused whenever it is still valid. */
async function openAdmin(page: Page) {
  await page.goto("/admin/settings");

  if (page.url().includes("/auth/sign-in")) {
    await signInAsAdmin(page);
    await page.goto("/admin/settings");
  }
}

async function saveDiscovery(
  page: Page,
  changes: {
    rss?: boolean;
    limit?: number;
    footerIcon?: boolean;
    full?: boolean;
  },
) {
  await openAdmin(page);
  await expect(
    page.getByRole("heading", { name: "SEO & Discovery", exact: true }),
  ).toBeVisible({ timeout: 25_000 });

  const rss = page.getByRole("checkbox", { name: "Enable RSS feed" });
  const footerIcon = page.getByRole("checkbox", {
    name: "Show RSS icon in footer",
  });
  // The dependent fields are disabled while the feed is off, so they change first when it is turned off
  // and after it is turned on.
  const turningOff = changes.rss === false;

  if (changes.rss !== undefined && turningOff) {
    await fillFeedFields(page, changes);
  }

  if (changes.rss !== undefined && (await rss.isChecked()) !== changes.rss) {
    await rss.click();
  }

  if (changes.rss !== undefined && !turningOff) {
    await fillFeedFields(page, changes);
  }

  if (changes.rss === undefined) {
    await fillFeedFields(page, changes);
  }

  if (
    changes.footerIcon !== undefined &&
    (await footerIcon.isChecked()) !== changes.footerIcon
  ) {
    await footerIcon.click();
  }

  await page.getByRole("button", { name: "Save changes" }).click();
  // The success notice appears only after every save step, so the page is idle by then. The status text
  // reads Saving while a save runs, so it cannot prove completion.
  await expect(page.getByText("Settings saved.", { exact: true })).toBeVisible({
    timeout: 25_000,
  });
}

/** Switches the public website template through the Admin appearance API, as the layout tests do. */
async function setWebsiteTemplate(
  page: Page,
  websiteTemplate: "minimal" | "magazine",
) {
  const response = await page.request.put(
    `${adminOrigin}/api/admin/settings/appearance`,
    {
      headers: { ...adminHeaders, "content-type": "application/json" },
      data: {
        websiteTemplate,
        templateSettings: DEFAULT_APPEARANCE.templateSettings,
        colorMode: DEFAULT_APPEARANCE.colorMode,
      },
    },
  );

  expect(response.status()).toBe(200);
}

async function fillFeedFields(
  page: Page,
  changes: { limit?: number; full?: boolean },
) {
  if (changes.limit !== undefined) {
    await page
      .getByRole("spinbutton", { name: "Number of posts" })
      .fill(String(changes.limit));
  }

  if (changes.full !== undefined) {
    await page
      .getByRole("button", {
        name: changes.full ? "Full content" : "Summary",
        exact: true,
      })
      .click();
  }
}

test.describe.serial("SEO and Discovery", () => {
  test.setTimeout(180_000);

  test("Settings keeps RSS preferences while the feed is off and restores them on save", async ({
    page,
  }) => {
    try {
      await saveDiscovery(page, { rss: false, limit: 35, full: true });
      await page.reload();
      await page.goto(`${publicOrigin}/en/`);
      await expect(
        page.locator('link[rel="alternate"][type="application/rss+xml"]'),
      ).toHaveCount(0);
      await openAdmin(page);

      await expect(
        page.getByRole("checkbox", { name: "Enable RSS feed" }),
      ).not.toBeChecked();
      await expect(
        page.getByRole("spinbutton", { name: "Number of posts" }),
      ).toBeDisabled();
      await expect(
        page.getByRole("spinbutton", { name: "Number of posts" }),
      ).toHaveValue("35");
      await expect(
        page.getByRole("button", { name: "Full content" }),
      ).toBeDisabled();
    } finally {
      await saveDiscovery(page, { rss: true, limit: 20, full: false });
    }
  });

  test("Public sitemap, robots file and feed are served with their contract", async ({
    request,
  }) => {
    const robots = await request.get(`${publicOrigin}/robots.txt`);

    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toContain("text/plain");
    expect(await robots.text()).toContain(
      `Sitemap: ${publicOrigin}/sitemap.xml`,
    );

    const sitemap = await request.get(`${publicOrigin}/sitemap.xml`);
    const sitemapBody = await sitemap.text();

    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()["content-type"]).toContain("application/xml");
    expect(sitemapBody).toContain("<urlset");
    expect(sitemapBody).toContain(`<loc>${publicOrigin}/en/</loc>`);

    const feed = await request.get(`${publicOrigin}/rss.xml`);
    const feedBody = await feed.text();

    expect(feed.status()).toBe(200);
    expect(feed.headers()["content-type"]).toContain("application/rss+xml");
    expect(feedBody).toContain('<rss version="2.0"');
    expect(feedBody).toContain(
      `<atom:link href="${publicOrigin}/rss.xml" rel="self"`,
    );

    // The channel link and every item link are absolute addresses on the public Web origin.
    const links = [...feedBody.matchAll(/<link>([^<]+)<\/link>/g)].map(
      ([, href]) => href,
    );

    expect(links.length).toBeGreaterThan(1);

    for (const href of links) {
      expect(href.startsWith(`${publicOrigin}/en/`)).toBe(true);
    }
  });

  test("The homepage, the posts archive and the tags index advertise the feed while it is enabled", async ({
    page,
  }) => {
    for (const path of ["/en/", "/en/posts", "/en/tags"]) {
      await page.goto(`${publicOrigin}${path}`);

      await expect(
        page.locator('link[rel="alternate"][type="application/rss+xml"]'),
      ).toHaveCount(1);
    }
  });

  test("The footer RSS icon follows its saved setting in both templates", async ({
    page,
  }) => {
    try {
      await saveDiscovery(page, { footerIcon: true });

      for (const websiteTemplate of ["minimal", "magazine"] as const) {
        await setWebsiteTemplate(page, websiteTemplate);
        await page.goto(`${publicOrigin}/en/`);

        const feedLink = page
          .getByRole("contentinfo")
          .getByRole("link", { name: "RSS feed" });

        await expect(feedLink).toHaveAttribute("href", "/rss.xml");
        await expect(feedLink).toHaveAttribute("title", "RSS feed");
      }
    } finally {
      await saveDiscovery(page, { footerIcon: false });
      await setWebsiteTemplate(page, DEFAULT_APPEARANCE.websiteTemplate);
      await page.goto(`${publicOrigin}/en/`);
      await expect(
        page.getByRole("contentinfo").getByRole("link", { name: "RSS feed" }),
      ).toHaveCount(0);
    }
  });

  test("Sitemap and feed follow a post through publication, a slug change and unpublication", async ({
    page,
    request,
  }) => {
    await openAdmin(page);
    const slug = `discovery-post-${crypto.randomUUID()}`;
    const created = ContentRecordSchema.parse(
      await (
        await page.request.post("/api/post", {
          headers: adminHeaders,
          data: {
            type: "POST",
            status: "DRAFT",
            slug,
            title: "Discovery post",
            tagIds: [],
          },
        })
      ).json(),
    );
    const address = `${publicOrigin}/en/posts/${slug}`;
    const guid = `nextpress-post-${created.id}`;

    expect(await publicText(request, "/sitemap.xml")).not.toContain(address);
    expect(await publicText(request, "/rss.xml")).not.toContain(slug);

    const published = ContentRecordSchema.parse(
      await (
        await page.request.put(`/api/post/${created.id}`, {
          headers: adminHeaders,
          data: {
            expectedVersion: created.workingVersion,
            status: "PUBLISHED",
            publishedAt: new Date().toISOString(),
          },
        })
      ).json(),
    );
    await expect
      .poll(async () =>
        (await publicText(request, "/sitemap.xml")).includes(
          `<loc>${address}</loc>`,
        ),
      )
      .toBe(true);
    await expect
      .poll(async () =>
        (await publicText(request, "/rss.xml")).includes(
          `<guid isPermaLink="false">${guid}</guid>`,
        ),
      )
      .toBe(true);

    const renamed = `${slug}-renamed`;
    const renameResponse = await page.request.put(`/api/post/${created.id}`, {
      headers: adminHeaders,
      data: { expectedVersion: published.workingVersion, slug: renamed },
    });
    expect(renameResponse.status()).toBe(200);
    const renamedRecord = ContentRecordSchema.parse(
      await renameResponse.json(),
    );
    const renamedAddress = `${publicOrigin}/en/posts/${renamed}`;

    await expect
      .poll(async () =>
        (await publicText(request, "/sitemap.xml")).includes(
          `<loc>${renamedAddress}</loc>`,
        ),
      )
      .toBe(true);
    expect(await publicText(request, "/sitemap.xml")).not.toContain(
      `<loc>${address}</loc>`,
    );
    // The feed item keeps its identifier across the slug change, and its link follows the new address.
    expect(await publicText(request, "/rss.xml")).toContain(
      `<guid isPermaLink="false">${guid}</guid>`,
    );
    expect(await publicText(request, "/rss.xml")).toContain(
      `<link>${renamedAddress}</link>`,
    );
    expect(await publicText(request, "/rss.xml")).not.toContain(
      `<link>${address}</link>`,
    );

    const unpublished = await page.request.put(`/api/post/${created.id}`, {
      headers: adminHeaders,
      data: { expectedVersion: renamedRecord.workingVersion, status: "DRAFT" },
    });
    expect(unpublished.status()).toBe(200);
    await expect
      .poll(async () =>
        (await publicText(request, "/sitemap.xml")).includes(renamedAddress),
      )
      .toBe(false);
    await expect
      .poll(async () =>
        (await publicText(request, "/rss.xml")).includes(
          `<guid isPermaLink="false">${guid}</guid>`,
        ),
      )
      .toBe(false);
  });

  test("A private draft of a published page leaves its sitemap lastmod unchanged until the draft is published", async ({
    page,
    request,
  }) => {
    await openAdmin(page);
    const slug = `discovery-page-${crypto.randomUUID()}`;
    const created = ContentRecordSchema.parse(
      await (
        await page.request.post("/api/pages", {
          headers: adminHeaders,
          data: {
            type: "PAGE",
            status: "DRAFT",
            slug,
            title: "Discovery page",
            tagIds: [],
          },
        })
      ).json(),
    );
    // A top-level standard page is canonical at its slug; nested pages would add their ancestors.
    const address = `${publicOrigin}/en/${slug}`;
    const publishedPage = await page.request.put(`/api/pages/${created.id}`, {
      headers: adminHeaders,
      data: { status: "PUBLISHED", expectedVersion: created.workingVersion },
    });
    expect(publishedPage.status()).toBe(200);
    expect(
      (
        await request.get(`http://localhost:49202/api/public/pages/${slug}`)
      ).status(),
    ).toBe(200);
    await expect
      .poll(async () =>
        lastmodOf(await publicText(request, "/sitemap.xml"), address),
      )
      .not.toBeNull();
    const before = lastmodOf(
      await publicText(request, "/sitemap.xml"),
      address,
    );

    const draft = await page.request.post(
      `/api/pages/${created.id}/revisions`,
      {
        headers: adminHeaders,
        data: {
          expectedVersion: 1,
          title: "Discovery private draft",
          slug,
          layout: "STANDARD",
          content: JSON.stringify(textDocument("Private draft body")),
          excerpt: JSON.stringify(textDocument("")),
          pageDocument: null,
        },
      },
    );
    expect(draft.status()).toBe(201);

    // A saved working copy is not public: the published title, and the sitemap's lastmod, stay as they were.
    expect(
      (
        await (
          await request.get(`http://localhost:49202/api/public/pages/${slug}`)
        ).json()
      ).title,
    ).toBe("Discovery page");
    expect(lastmodOf(await publicText(request, "/sitemap.xml"), address)).toBe(
      before,
    );

    const list = RevisionListSchema.parse(
      await (
        await page.request.get(`/api/pages/${created.id}/revisions`)
      ).json(),
    );
    const revision = list.revisions.find(
      ({ title }) => title === "Discovery private draft",
    );
    expect(revision).toBeDefined();
    const publish = await page.request.patch(
      `/api/pages/${created.id}/revisions`,
      {
        headers: adminHeaders,
        data: {
          action: "publish",
          expectedVersion: list.version,
          revisionId: revision?.id,
        },
      },
    );
    expect(publish.status()).toBe(200);

    await expect
      .poll(async () =>
        lastmodOf(await publicText(request, "/sitemap.xml"), address),
      )
      .not.toBe(before);
    await expect
      .poll(
        async () =>
          (
            await (
              await request.get(
                `http://localhost:49202/api/public/pages/${slug}`,
              )
            ).json()
          ).title,
      )
      .toBe("Discovery private draft");

    const unpublished = await page.request.put(`/api/pages/${created.id}`, {
      headers: adminHeaders,
      data: { status: "DRAFT", expectedVersion: list.version + 1 },
    });
    expect(unpublished.status()).toBe(200);
    await expect
      .poll(async () =>
        (await publicText(request, "/sitemap.xml")).includes(address),
      )
      .toBe(false);
  });
});
