// Seeds the NextPress product showcase through the Admin API, so every record passes the same validation,
// revision and media processing as an editor's work. The seed never overwrites a record that already exists:
// a rerun skips anything matched by slug, filename, tag name or menu target, so editorial changes survive.
//
// Two stages, run in this order:
//   1. node scripts/showcase/seed.mjs                   content, supplementary media, Homepage and menus
//   2. node scripts/showcase/capture.mjs                product screenshots from the running stack
//   3. node scripts/showcase/seed.mjs --screenshots     import the screenshots and attach them to content
//
// Both stages need a local stack that is running and an administrator in ADMIN_EMAIL and ADMIN_PASSWORD. Set
// ALLOW_SHOWCASE_SEED=true. The Admin origin defaults to http://localhost:49101 and can be changed with
// --admin-origin.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  demoPost,
  drafts,
  homepage,
  menus,
  pages,
  posts,
  productCovers,
  postCategories,
  categories,
  productInlines,
  scheduledPosts,
  siteDescription,
  supplementaryMedia,
  tags,
} from "./content.mjs";
import { assertLocalShowcaseTarget, optionValue } from "./target.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const adminOrigin = optionValue(
  process.argv,
  "--admin-origin",
  "http://localhost:49101",
);
const screenshotDirectory = path.resolve(
  optionValue(
    process.argv,
    "--screenshot-dir",
    path.join(here, "../../.notes/showcase-screenshots"),
  ),
);
const contentRecords = [...posts, demoPost, ...scheduledPosts, ...drafts];
// Installation writes this placeholder as the site description. Only that exact value is replaced.
const installationSiteDescription = "NextPress admin";
const importScreenshotsOnly = process.argv.includes("--screenshots");
// Leaves the site description and the Homepage composition as they are, for installs into databases an editor already uses.
const skipSettings = process.argv.includes("--skip-settings");
const replaceHomepage = process.argv.includes("--replace-homepage");
// Comma-separated screenshot names whose captured image changed; see refreshScreenshots.
const refreshScreenshotNames = optionValue(
  process.argv,
  "--refresh-screenshots",
  "",
)
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);
const summary = { created: [], kept: [] };
// Admin captures are deferred until the Admin user and profile redesign is integrated (see docs/development.md).
// Admin captures are imported only where the dataset places them. The others stay in the capture folder, so the
// Media Library holds no unused Admin screens.
const placedScreenNames = new Set([
  ...Object.values(productCovers),
  ...Object.values(productInlines).map((inline) => inline.shot),
]);
// Viewport widths used for the captures, so the alternative text can name the width.
const viewportWidths = { desktop: 1440, tablet: 768, mobile: 390 };
const cookies = new Map();

try {
  assertLocalShowcaseTarget({
    environment: process.env,
    adminOrigin,
    requireSeedFlag: true,
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const adminEmail = requireEnvironment("ADMIN_EMAIL");
const adminPassword = requireEnvironment("ADMIN_PASSWORD");

main().then(
  () => {
    console.log(
      `Showcase seed OK: created ${summary.created.length}, kept ${summary.kept.length} existing items.`,
    );

    for (const entry of summary.created) {
      console.log(`  created ${entry}`);
    }

    for (const entry of summary.kept) {
      console.log(`  kept ${entry}`);
    }
  },
  (error) => {
    console.error(`Showcase seed failed: ${error.message}`);
    process.exitCode = 1;
  },
);

async function main() {
  await signIn();

  if (refreshScreenshotNames.length > 0) {
    await refreshScreenshots(refreshScreenshotNames);

    return;
  }

  if (importScreenshotsOnly) {
    await importScreenshots();

    return;
  }

  if (!skipSettings) {
    await ensureSiteDescription();
  }

  const tagIds = await ensureTags();
  const categoryIds = await ensureCategories();
  const media = await ensureMedia();
  const records = await ensureContent({ tagIds, categoryIds, media });
  await ensureCategoryLinks(records, categoryIds);

  if (!skipSettings) {
    await ensureHomepage(records, { replace: replaceHomepage, categoryIds });
  }

  await ensureMenus(records);
}

// ---------- Environment ----------

function requireEnvironment(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is required to sign in as the administrator.`);
  }

  return value;
}

// ---------- HTTP ----------

// The API throttles creations per user. A throttled request is rejected before any work, so it is safe to wait
// for Retry-After and send the same request again. The limit itself is not changed.
const maxThrottleWaits = 12;

async function api(pathname, options = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await send(pathname, options);

    if (response.status === 429 && attempt < maxThrottleWaits) {
      const seconds = Number(response.headers.get("retry-after")) || 60;

      console.log(
        `Throttled by the API; waiting ${seconds}s before retrying ${pathname}`,
      );
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
      continue;
    }

    return readResponse(response, options.method ?? "GET", pathname);
  }
}

async function send(
  pathname,
  { method = "GET", body, headers = {}, rawBody } = {},
) {
  const requestHeaders = {
    origin: adminOrigin,
    ...(cookies.size
      ? {
          cookie: [...cookies]
            .map(([name, value]) => `${name}=${value}`)
            .join("; "),
        }
      : {}),
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders["content-type"] = "application/json";
  }

  const response = await fetch(`${adminOrigin}${pathname}`, {
    method,
    headers: requestHeaders,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });

  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const separator = pair.indexOf("=");

    cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }

  return response;
}

async function readResponse(response, method, pathname) {
  const text = await response.text();
  const payload = text ? safeJson(text) : null;

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "error" in payload
        ? payload.error
        : response.statusText;

    throw new Error(
      `${method} ${pathname} returned ${response.status}: ${detail}`,
    );
  }

  return payload;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function signIn() {
  await api("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: adminEmail, password: adminPassword },
  });
}

// ---------- Taxonomy ----------

// The public tag list only shows tags that are in use, so the admin taxonomy list is read instead.
async function ensureTags() {
  const existing = await listAll(
    (page) => `/api/admin/tags?type=TAG&page=${page}&limit=50`,
    "items",
  );
  const byName = new Map(
    existing.map((item) => [item.name.toLowerCase(), item.id]),
  );

  for (const name of tags) {
    if (byName.has(name.toLowerCase())) {
      summary.kept.push(`tag ${name}`);
      continue;
    }

    const created = await api("/api/tags", { method: "POST", body: { name } });

    byName.set(name.toLowerCase(), created.id);
    summary.created.push(`tag ${name}`);
  }

  return byName;
}

async function ensureCategories() {
  const existing = await listAll(
    (page) => `/api/admin/tags?type=CATEGORY&page=${page}&limit=50`,
    "items",
  );
  const byName = new Map(
    existing.map((item) => [item.name.toLowerCase(), item.id]),
  );

  for (const name of categories) {
    if (byName.has(name.toLowerCase())) {
      summary.kept.push(`category ${name}`);
      continue;
    }

    const created = await api("/api/admin/tags", {
      method: "POST",
      body: { name, slug: name.toLowerCase().replace(/\s+/g, "-") },
    });

    byName.set(name.toLowerCase(), created.id);
    summary.created.push(`category ${name}`);
  }

  return byName;
}

// Existing stories are brought to their category set through the same update the editor uses. A story whose
// categories already match is left alone, so a rerun adds no revision.
async function ensureCategoryLinks(records, categoryIds) {
  for (const [slug, names] of Object.entries(postCategories)) {
    const record = records.get(slug);

    if (!record) {
      throw new Error(`Category links for ${slug} need the story to exist.`);
    }

    const wanted = categoryIdsFor(names, categoryIds).sort();
    const detail = await getItem(`/api/post/${record.id}`);
    const current = (detail.categories ?? []).map(({ id }) => id).sort();

    if (JSON.stringify(current) === JSON.stringify(wanted)) {
      summary.kept.push(`categories ${slug}`);
      continue;
    }

    await api(`/api/post/${record.id}`, {
      method: "PUT",
      body: {
        expectedVersion: detail.workingVersion ?? 0,
        categoryIds: wanted,
      },
    });
    summary.created.push(`categories ${slug}`);
  }
}

function resolveCategories(record, categoryIds) {
  return categoryIdsFor(postCategories[record.slug] ?? [], categoryIds);
}

function categoryIdsFor(names, categoryIds) {
  return names.map((name) => {
    const id = categoryIds.get(name.toLowerCase());

    if (!id) {
      throw new Error(`Category ${name} is not installed.`);
    }

    return id;
  });
}

// ---------- Media ----------

// Walks a folder path, reusing each folder that already exists beneath its parent, and returns the leaf ID.
async function ensureFolderPath(segments) {
  let parentId = null;

  for (const name of segments) {
    const siblings = await listChildFolders(parentId);
    const match = siblings.find((item) => item.name === name);

    if (match) {
      parentId = match.id;
      continue;
    }

    const created = await api("/api/media/folders", {
      method: "POST",
      body: { name, parentId },
    });

    parentId = created.id;
    summary.created.push(`folder ${name}`);
  }

  return parentId;
}

// Every asset in every folder. The plain media list omits file names, so folders are walked to find them.
async function listAllMediaAssets() {
  const assets = [];

  async function visit(folderId) {
    const query = new URLSearchParams({ kind: "all" });

    if (folderId) {
      query.set("folderId", folderId);
    }

    const library = await api(`/api/media/library?${query}`);

    assets.push(...(library.items ?? []));

    const folders = await listChildFolders(folderId);

    for (const folder of folders) {
      await visit(folder.id);
    }
  }

  await visit(null);

  return assets;
}

async function listChildFolders(parentId) {
  const query = parentId ? `?parentId=${encodeURIComponent(parentId)}` : "";

  return (await api(`/api/media/folders${query}`)).items ?? [];
}

// Detail routes wrap the record in an `item` field.
async function getItem(pathname) {
  return (await api(pathname)).item;
}

async function ensureMedia() {
  const existing = await listAllMediaAssets();
  const byFilename = new Map(existing.map((asset) => [asset.filename, asset]));
  const byKey = new Map();

  for (const item of supplementaryMedia) {
    const current = byFilename.get(item.filename);

    if (current) {
      byKey.set(item.key, current);

      // An upload whose metadata request failed has no caption yet. Its attribution is applied now; nothing else changes.
      if (!current.caption && item.caption) {
        await applyMetadata(current, item);
        summary.created.push(`metadata for media ${item.filename}`);
      } else {
        summary.kept.push(`media ${item.filename}`);
      }

      continue;
    }

    const folderId = await ensureFolderPath(item.folder);
    const bytes = await readFile(path.join(here, item.file));

    const asset =
      item.kind === "document"
        ? await uploadDocument(item, bytes, folderId)
        : await uploadImage(item, bytes, folderId);

    byKey.set(item.key, asset);
    summary.created.push(`media ${item.filename}`);
  }

  return byKey;
}

async function uploadImage(item, bytes, folderId) {
  const asset = await api("/api/media", {
    method: "POST",
    body: {
      data: bytes.toString("base64"),
      mime: item.filename.endsWith(".png") ? "image/png" : "image/jpeg",
      alt: item.alt,
      filename: item.filename,
      folderId,
    },
  });

  return applyMetadata(asset, item);
}

async function uploadDocument(item, bytes, folderId) {
  const query = new URLSearchParams({ filename: item.filename });

  if (folderId) {
    query.set("folderId", folderId);
  }

  const document = await api(`/api/documents?${query}`, {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    rawBody: bytes,
  });

  return applyMetadata(document, item);
}

// The metadata schema is strict and expects every field, so the unused ones are sent as null.
async function applyMetadata(asset, item) {
  await api(`/api/media/${asset.id}/metadata`, {
    method: "PATCH",
    body: {
      title: item.title ?? null,
      alt: item.alt || null,
      caption: item.caption ?? null,
      description: null,
    },
  });

  return asset;
}

// ---------- Posts and pages ----------

async function ensureContent({ tagIds, categoryIds, media }) {
  const existing = await loadExistingContent();
  const records = new Map();

  for (const record of [...pages, ...contentRecords]) {
    const current = existing.get(record.slug);

    if (current) {
      records.set(record.slug, current);
      summary.kept.push(`content ${record.slug}`);
      continue;
    }

    const created = await createRecord(record, {
      tagIds,
      categoryIds,
      media,
    });
    records.set(record.slug, created);
    summary.created.push(`content ${record.slug}`);
  }

  return records;
}

async function loadExistingContent() {
  const postItems = await listAll(
    (page) => `/api/post?page=${page}&limit=50`,
    "items",
  );

  const pageItems = await listAll(
    (page) => `/api/pages?page=${page}&limit=50`,
    "items",
  );
  const bySlug = new Map();

  for (const item of [...postItems, ...pageItems]) {
    bySlug.set(item.slug, { id: item.id, slug: item.slug });
  }

  return bySlug;
}

// A new record is created as a draft, so its first revision holds the draft text. Published records are then saved
// again with their final status, which adds the publication revision. Scheduled records get a future time.
async function createRecord(record, { tagIds, categoryIds, media }) {
  const isPost = contentRecords.includes(record);
  const isDraftOnly = drafts.includes(record);
  const coverId = record.cover ? (media.get(record.cover)?.id ?? null) : null;
  const initialExcerpt = record.earlier?.excerpt ?? record.excerpt ?? "";
  const body = {
    type: isPost ? "POST" : "PAGE",
    status: "DRAFT",
    slug: record.slug,
    title: record.title,
    excerpt: serializeParagraph(initialExcerpt),
    content: serializeBlocks(record.blocks, media),
    layout: record.layout ?? "STANDARD",
    publishedAt: null,
    tagIds: resolveTags(record, tagIds),
    ...(isPost ? { categoryIds: resolveCategories(record, categoryIds) } : {}),
    ...(coverId ? { coverId } : {}),
    ...(record.galleryKeys
      ? { galleryIds: record.galleryKeys.map((key) => media.get(key).id) }
      : {}),
    ...(record.editorialLabel ? { editorialLabel: record.editorialLabel } : {}),
  };

  const created = await api(isPost ? "/api/post" : "/api/pages", {
    method: "POST",
    body,
  });

  const version = created.workingVersion ?? created.version ?? 0;

  if (isDraftOnly) {
    return { id: created.id, slug: record.slug };
  }

  const scheduledAt = record.relativeDays
    ? new Date(Date.now() + record.relativeDays * 86_400_000)
    : null;

  await api(isPost ? `/api/post/${created.id}` : `/api/pages/${created.id}`, {
    method: "PUT",
    body: {
      expectedVersion: version,
      status: "PUBLISHED",
      excerpt: serializeParagraph(record.excerpt ?? ""),
      publishedAt: scheduledAt
        ? scheduledAt.toISOString()
        : (record.publishedAt ?? null),
    },
  });

  return { id: created.id, slug: record.slug };
}

function resolveTags(record, tagIds) {
  return (record.tags ?? []).map((name) => {
    const id = tagIds.get(name.toLowerCase());

    if (!id) {
      throw new Error(`Unknown tag in content ${record.slug}: ${name}`);
    }

    return id;
  });
}

function serializeParagraph(text) {
  return JSON.stringify({
    version: 1,
    blocks: [{ type: "paragraph", children: [{ text }] }],
  });
}

function serializeBlocks(blocks, media) {
  const resolved = blocks.map((block) => {
    if (block.type !== "image") {
      return block;
    }

    const asset = media.get(block.mediaKey);

    if (!asset) {
      throw new Error(`Unknown media key in image block: ${block.mediaKey}`);
    }

    return imageBlock(asset, block.alt);
  });

  return JSON.stringify({ version: 1, blocks: resolved });
}

function imageBlock(asset, alt) {
  return {
    type: "image",
    mediaId: asset.id,
    alt,
    width: asset.width ?? null,
    height: asset.height ?? null,
    children: [{ text: "" }],
  };
}

// ---------- Homepage ----------

// Installation records one revision for the Homepage. Any later revision means an editor has already worked on it,
// so the composition is left alone. The read value cannot be used for this, because an unset composition reads back
// as the default structure.
// --replace-homepage saves the demo composition over an edited Homepage. It is a deliberate, one-time choice: the
// composition is saved as a working draft and then published, and earlier revisions are kept.
async function ensureHomepage(records, { replace, categoryIds }) {
  const { id } = await api("/api/pages?select=homepage");
  const history = await api(`/api/pages/${id}/revisions`);

  if (!replace && (history.revisions ?? []).length > 1) {
    summary.kept.push("homepage composition");

    return;
  }

  const slugId = (slug) => {
    const record = records.get(slug);

    if (!record) {
      throw new Error(
        `Homepage refers to content that does not exist: ${slug}`,
      );
    }

    return record.id;
  };

  const composition = {
    base: {
      mode: "latest",
      pageId: null,
      latest: {
        limit: homepage.base.latestLimit,
        excludeDisplayed: homepage.base.excludeDisplayed,
      },
    },
    order: homepage.order,
    carousel: {
      enabled: homepage.carousel.enabled,
      visibleOn: {
        minimal: homepage.carousel.minimal,
        magazine: homepage.carousel.magazine,
      },
      mode: homepage.carousel.mode,
      slides: homepage.carousel.slides,
      contentIds: [],
    },
    featured: {
      enabled: homepage.featured.enabled,
      mode: homepage.featured.mode,
      postIds: [],
      layout: homepage.featured.layout,
    },
    categories: {
      enabled: homepage.categories.enabled,
      categoryIds: categoryIdsFor(
        homepage.categories.categoryNames,
        categoryIds,
      ),
    },
    ticker: {
      enabled: homepage.ticker.enabled,
      postIds: homepage.ticker.postSlugs.map(slugId),
    },
  };

  const current = await getItem(`/api/pages/${id}`);

  const saved = await api(`/api/pages/${id}`, {
    method: "PUT",
    body: {
      expectedVersion: current.workingVersion ?? 0,
      homepageComposition: composition,
    },
  });
  summary.created.push("homepage composition (saved as draft)");

  if (replace) {
    await api(`/api/pages/${id}`, {
      method: "PUT",
      body: {
        expectedVersion:
          saved.item?.workingVersion ??
          saved.workingVersion ??
          (current.workingVersion ?? 0) + 1,
        status: "PUBLISHED",
      },
    });
    summary.created.push("homepage composition (published)");
  }
}

// ---------- Site settings ----------

// The settings write takes the whole payload, so the current settings are read and written back with one field changed.
async function ensureSiteDescription() {
  const settings = await api("/api/admin/settings");

  if (settings.siteDescription !== installationSiteDescription) {
    summary.kept.push("site description");

    return;
  }

  await api("/api/admin/settings", {
    method: "PUT",
    body: { ...settings, siteDescription },
  });
  summary.created.push("site description");
}

// ---------- Menus ----------

async function ensureMenus(records) {
  const existingMenus = await api("/api/admin/navigation");

  for (const [location, entries] of [
    ["header", menus.header],
    ["footer", menus.footer],
  ]) {
    const menu = existingMenus.find((candidate) =>
      candidate.locations.includes(location),
    );

    if (!menu) {
      throw new Error(
        `The ${location} menu is missing; installation should create it.`,
      );
    }

    const items = menu.items.map(toMenuItem);
    const present = new Set(items.map((item) => item.value));
    let added = 0;

    for (const entry of entries) {
      const value = entryValue(entry, records);

      if (present.has(value)) {
        continue;
      }

      items.push({
        id: `showcase-${location}-${items.length + 1}`,
        parentId: null,
        kind: entry.kind,
        label: entry.label,
        value,
        newTab: false,
        visible: true,
      });
      present.add(value);
      added += 1;
    }

    if (added === 0) {
      summary.kept.push(`${location} menu items`);
      continue;
    }

    await api("/api/admin/navigation", {
      method: "POST",
      body: {
        action: "update",
        id: menu.id,
        version: menu.version,
        menu: { name: menu.name, locations: menu.locations, items },
      },
    });
    summary.created.push(`${location} menu items (${added})`);
  }
}

function entryValue(entry, records) {
  if (entry.kind === "internal" || entry.kind === "external") {
    return entry.value;
  }

  const record = records.get(entry.target);

  if (!record) {
    throw new Error(`Menu refers to missing content: ${entry.target}`);
  }

  return record.id;
}

function toMenuItem(item) {
  return {
    id: item.id,
    parentId: item.parentId ?? null,
    kind: item.kind,
    label: item.label ?? "",
    value: item.value,
    newTab: Boolean(item.newTab),
    visible: item.visible ?? true,
  };
}

// ---------- Product screenshots (stage 3) ----------

// Imports the captured screenshots into their folders and attaches them. Each attachment is skipped when it is
// already in place, and a cover is replaced only while it still holds a seeded photograph.
async function importScreenshots() {
  const files = (await readdir(screenshotDirectory))
    .filter((name) => name.endsWith(".webp"))
    .filter((name) => {
      const shotName = name.slice(0, -".webp".length);

      return !shotName.startsWith("admin-") || placedScreenNames.has(shotName);
    })
    .sort();

  if (files.length === 0) {
    throw new Error(
      `No screenshots in ${screenshotDirectory}; run scripts/showcase/capture.mjs first.`,
    );
  }

  const shots = await uploadScreenshots(files);
  const media = await listAllMediaAssets();
  const seededIds = new Set(
    media
      .filter((asset) =>
        supplementaryMedia.some((item) => item.filename === asset.filename),
      )
      .map((asset) => asset.id),
  );
  const records = await loadExistingContent();

  await attachCovers({ shots, seededIds, records });
  await insertInlineScreenshots({ shots, records });
}

// Updates the alternative text of an earlier upload when its description has changed, and leaves everything else.
async function refreshScreenshotAlt(asset, name) {
  if (asset.alt === screenshotAlt(name)) {
    return;
  }

  await applyMetadata(asset, {
    title: humanize(name),
    alt: screenshotAlt(name),
    caption: "Screenshot of NextPress, captured from the showcase site.",
  });
  summary.created.push(`alt text for screenshot ${name}`);
}

async function uploadScreenshots(files) {
  const existing = await listAllMediaAssets();
  const byFilename = new Map(existing.map((asset) => [asset.filename, asset]));
  const shots = new Map();

  for (const file of files) {
    const name = path.basename(file, ".webp");
    const current = byFilename.get(file);

    if (current) {
      shots.set(name, current);
      await refreshScreenshotAlt(current, name);
      summary.kept.push(`screenshot ${name}`);
      continue;
    }

    shots.set(name, await storeScreenshot(file, name));
    summary.created.push(`screenshot ${name}`);
  }

  return shots;
}

// Uploads one captured file into its folder, with the alternative text and caption the seed uses for screenshots.
async function storeScreenshot(file, name) {
  const folderId = await ensureFolderPath(screenshotFolder(name));
  const bytes = await readFile(path.join(screenshotDirectory, file));

  const asset = await api("/api/media", {
    method: "POST",
    body: {
      data: bytes.toString("base64"),
      mime: "image/webp",
      alt: screenshotAlt(name),
      filename: file,
      folderId,
    },
  });

  await applyMetadata(asset, {
    title: humanize(name),
    alt: screenshotAlt(name),
    caption: "Screenshot of NextPress, captured from the showcase site.",
  });

  return asset;
}

// Replaces the image of screenshots whose capture changed. The media file cannot be replaced in place, so the new file
// is uploaded under the same name, every cover and inline image that used the old record is pointed at the new one
// through the editor's update route, and the old record is deleted only after the API reports that nothing uses it.
async function refreshScreenshots(names) {
  const existing = await listAllMediaAssets();
  const records = await loadExistingContent();

  for (const name of names) {
    const file = `${name}.webp`;
    const copies = existing
      .filter((asset) => asset.filename === file)
      .sort((first, second) =>
        (first.createdAt ?? "").localeCompare(second.createdAt ?? ""),
      );

    if (copies.length === 0 || copies.length > 2) {
      throw new Error(
        `Expected one earlier copy of ${file} and at most one replacement; found ${copies.length}.`,
      );
    }

    // A rerun after an interrupted refresh reuses the replacement that the earlier run uploaded.
    const [old] = copies;
    const fresh =
      copies.length === 2 ? copies[1] : await storeScreenshot(file, name);
    await repointCovers(name, old, fresh, records);
    await repointInlines(name, old, fresh, records);

    // The API keeps a file that a revision still records, so the earlier file is deleted only when nothing uses it.
    // A kept file is renamed in its title, so the library shows which copy is current.
    const { inUse } = await api(`/api/media/${old.id}/metadata`);

    if (inUse === false) {
      await api(`/api/media/${old.id}`, { method: "DELETE" });
      summary.created.push(
        `refreshed screenshot ${name}, earlier file deleted`,
      );
      continue;
    }

    if (!old.title?.startsWith("Superseded")) {
      await applyMetadata(old, {
        title: `Superseded: ${humanize(name)}`,
        alt: old.alt ?? screenshotAlt(name),
        caption:
          old.caption ??
          "Earlier screenshot, kept because a revision records it.",
      });
    }

    summary.created.push(
      `refreshed screenshot ${name}, earlier file kept in revision history`,
    );
  }
}

async function repointCovers(name, old, fresh, records) {
  for (const [slug, shotName] of Object.entries(productCovers)) {
    if (shotName !== name) {
      continue;
    }

    const detail = await getItem(`/api/post/${records.get(slug).id}`);

    if (detail.cover?.id !== old.id) {
      continue;
    }

    await api(`/api/post/${records.get(slug).id}`, {
      method: "PUT",
      body: { expectedVersion: detail.workingVersion ?? 0, coverId: fresh.id },
    });
  }
}

async function repointInlines(name, old, fresh, records) {
  for (const [slug, inline] of Object.entries(productInlines)) {
    if (inline.shot !== name) {
      continue;
    }

    const detail = await getItem(`/api/post/${records.get(slug).id}`);
    const blocks = storedBlocks(detail.content);
    const updated = blocks.map((block) =>
      block.type === "image" && block.mediaId === old.id
        ? {
            ...block,
            mediaId: fresh.id,
            width: fresh.width ?? null,
            height: fresh.height ?? null,
            alt: inline.alt,
          }
        : block,
    );

    if (updated.every((block, index) => block === blocks[index])) {
      continue;
    }

    await api(`/api/post/${records.get(slug).id}`, {
      method: "PUT",
      body: {
        expectedVersion: detail.workingVersion ?? 0,
        content: JSON.stringify({ version: 1, blocks: updated }),
      },
    });
  }
}

function screenshotFolder(name) {
  if (name.startsWith("minimal-")) {
    return ["NextPress", "Templates", "Minimal"];
  }

  if (name.startsWith("magazine-")) {
    return ["NextPress", "Templates", "Magazine"];
  }

  if (name.startsWith("admin-")) {
    return ["NextPress", "Admin"];
  }

  return ["NextPress", "Responsive"];
}

// Describes a capture from its name, such as "minimal-homepage-desktop", so the alternative text says what is shown.
function screenshotAlt(name) {
  const parts = name.split("-");
  const width = parts[parts.length - 1];

  if (!Object.hasOwn(viewportWidths, width)) {
    return `Screenshot of the NextPress ${humanize(name).toLowerCase()} screen.`;
  }

  const [template, ...subject] = parts;

  return `Screenshot of the ${humanize(template)} ${subject.slice(0, -1).join(" ")} at ${width} width.`;
}

function humanize(name) {
  const words = name.replace(/[-_]+/g, " ").trim();

  return words.charAt(0).toUpperCase() + words.slice(1);
}

async function attachCovers({ shots, seededIds, records }) {
  for (const [slug, shotName] of Object.entries(productCovers)) {
    const record = records.get(slug);
    const shot = shots.get(shotName);

    if (!record || !shot) {
      throw new Error(
        `Cover for ${slug} needs both the post and the screenshot ${shotName}.`,
      );
    }

    const detail = await getItem(`/api/post/${record.id}`);
    const currentCoverId = detail.cover?.id ?? null;

    if (currentCoverId === shot.id) {
      summary.kept.push(`cover ${slug}`);
      continue;
    }

    if (currentCoverId && !seededIds.has(currentCoverId)) {
      summary.kept.push(`cover ${slug} (set by an editor)`);
      continue;
    }

    await api(`/api/post/${record.id}`, {
      method: "PUT",
      body: { expectedVersion: detail.workingVersion ?? 0, coverId: shot.id },
    });
    summary.created.push(`cover ${slug}`);
  }
}

// Inserts one screenshot after the first paragraph. The save is an ordinary edit, so it adds a revision.
// Only the screenshot the mapping names is kept. An earlier screenshot from this import is removed when the mapping
// changes, so an article never keeps an image that no longer matches its text. Other editorial images stay.
async function insertInlineScreenshots({ shots, records }) {
  const screenshotIds = new Set([...shots.values()].map((asset) => asset.id));

  for (const [slug, inline] of Object.entries(productInlines)) {
    const record = records.get(slug);
    const shot = shots.get(inline.shot);

    if (!record || !shot) {
      throw new Error(
        `Inline image for ${slug} needs both the post and the screenshot ${inline.shot}.`,
      );
    }

    const detail = await getItem(`/api/post/${record.id}`);
    const blocks = storedBlocks(detail.content);
    const retained = blocks.filter(
      (block) =>
        !(
          block.type === "image" &&
          screenshotIds.has(block.mediaId) &&
          block.mediaId !== shot.id
        ),
    );
    const placed = retained.some(
      (block) => block.type === "image" && block.mediaId === shot.id,
    );

    if (placed && retained.length === blocks.length) {
      summary.kept.push(`inline ${inline.shot} in ${slug}`);
      continue;
    }

    const updated = [...retained];

    if (!placed) {
      updated.splice(1, 0, imageBlock(shot, inline.alt));
    }

    await api(`/api/post/${record.id}`, {
      method: "PUT",
      body: {
        expectedVersion: detail.workingVersion ?? 0,
        content: JSON.stringify({ version: 1, blocks: updated }),
      },
    });
    summary.created.push(`inline ${inline.shot} in ${slug}`);
  }
}

// The detail route returns the stored blocks (as an array, or inside a document), while the write route takes the
// serialized document. Each shape is read here so an existing article can be inspected in any of them.
function storedBlocks(content) {
  if (typeof content === "string") {
    return JSON.parse(content).blocks;
  }

  return Array.isArray(content) ? content : content.blocks;
}

// ---------- Pagination helper ----------

async function listAll(pathFor, key) {
  const results = [];

  for (let page = 1; page < 100; page += 1) {
    const response = await api(pathFor(page));
    const items = response[key] ?? [];

    results.push(...items);

    if (items.length < 50) {
      break;
    }
  }

  return results;
}
