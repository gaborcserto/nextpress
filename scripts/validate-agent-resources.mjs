import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Mirrors GitHub's heading anchors; duplicate-heading suffixes are not modelled.
function githubSlug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

function markdownAnchors(markdown) {
  const anchors = new Set();
  let inFence = false;

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }

    const heading = inFence ? null : line.match(/^#{1,6}\s+(.+?)\s*$/);

    if (heading) {
      anchors.add(githubSlug(heading[1]));
    }
  }

  return anchors;
}

async function readRootScripts(base) {
  try {
    const manifest = JSON.parse(
      await readFile(path.join(base, "package.json"), "utf8"),
    );

    return new Set(Object.keys(manifest.scripts ?? {}));
  } catch {
    return null;
  }
}

async function collectMarkdown(base, directory) {
  const files = [];

  for (const entry of await readdir(path.join(base, directory), {
    withFileTypes: true,
  })) {
    const filename = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await collectMarkdown(base, filename)));
    } else if (entry.name.endsWith(".md")) {
      files.push(filename);
    }
  }

  return files;
}

async function claudeEntryExists(base) {
  try {
    await readFile(path.join(base, "CLAUDE.md"));

    return true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return false;
  }
}

async function validateSkillFrontmatter(base, name, errors) {
  const filename = path.join(".agents", "skills", name, "SKILL.md");
  let body;

  try {
    body = await readFile(path.join(base, filename), "utf8");
  } catch {
    errors.push(`${filename}: missing SKILL.md`);

    return;
  }

  const frontmatter = body
    .replace(/^\uFEFF/, "")
    .match(
      /^---\r?\nname: ([a-z0-9-]+)\r?\ndescription: ([^\r\n]+)\r?\n---(?:\r?\n|$)/,
    );

  if (!frontmatter) {
    errors.push(`${filename}: invalid skill frontmatter`);
  } else if (frontmatter[1] !== name) {
    errors.push(`${filename}: skill name must match directory ${name}`);
  }
}

async function listSkillNames(base) {
  const names = [];

  for (const dirent of await readdir(path.join(base, ".agents", "skills"), {
    withFileTypes: true,
  })) {
    if (dirent.isDirectory()) {
      names.push(dirent.name);
    }
  }

  return names;
}

function referencesIn(body) {
  return [...body.matchAll(/\]\(([^)]+)\)/g)]
    .map((m) => m[1])
    .concat(
      [...body.matchAll(/(?:^|\s)(\.\.?\/[^\s`),]+)/gm)].map((m) => m[1]),
      [...body.matchAll(/^@([^\s]+)$/gm)].map((m) => m[1]),
    );
}

async function validateLocalReference(base, filename, ref, errors) {
  if (/^https?:/.test(ref)) {
    return;
  }

  const hashIndex = ref.indexOf("#");
  const linkPath = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
  const anchor = hashIndex === -1 ? null : ref.slice(hashIndex + 1);
  const target =
    linkPath === ""
      ? path.join(base, filename)
      : path.resolve(path.dirname(path.join(base, filename)), linkPath);
  let targetText;

  try {
    targetText = await readFile(target, "utf8");
  } catch {
    errors.push(`${filename}: missing local reference ${ref}`);

    return;
  }

  if (
    anchor !== null &&
    target.endsWith(".md") &&
    !markdownAnchors(targetText).has(anchor)
  ) {
    errors.push(`${filename}: missing anchor ${ref}`);
  }
}

async function validateResourceFile(base, filename, scripts, errors) {
  let body;

  try {
    body = await readFile(path.join(base, filename), "utf8");
  } catch {
    return;
  }

  for (const ref of referencesIn(body)) {
    await validateLocalReference(base, filename, ref, errors);
  }

  for (const match of body.matchAll(/npm run ([a-zA-Z0-9:_-]+)/g)) {
    if (!scripts.has(match[1])) {
      errors.push(`${filename}: unknown root npm script ${match[1]}`);
    }
  }
}

async function validateRegistry(base, skillNames, scripts, errors) {
  const index = await readFile(path.join(base, ".agents/README.md"), "utf8");

  for (const match of index.matchAll(/`((?:skills|workflows)\/[^`]+)`/g)) {
    try {
      await readFile(path.join(base, ".agents", match[1]));
    } catch {
      errors.push(`.agents/README.md: missing resource ${match[1]}`);
    }
  }

  for (const name of skillNames) {
    if (!index.includes(`\`skills/${name}/SKILL.md\``)) {
      errors.push(`.agents/README.md: skill ${name} is not registered`);
    }
  }

  for (const match of index.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts.has(match[1])) {
      errors.push(`.agents/README.md: unknown root npm script ${match[1]}`);
    }
  }
}

export async function validateAgentResources(base = root) {
  const scripts = await readRootScripts(base);

  if (!scripts) {
    return ["Cannot read root package.json"];
  }

  const errors = [];
  const skillNames = await listSkillNames(base);
  const resources = [
    ".agents/README.md",
    "AGENTS.md",
    ...(await collectMarkdown(base, ".agents")),
  ];

  if (await claudeEntryExists(base)) {
    resources.push("CLAUDE.md");
  }

  for (const name of skillNames) {
    await validateSkillFrontmatter(base, name, errors);
  }

  for (const filename of new Set(resources)) {
    await validateResourceFile(base, filename, scripts, errors);
  }

  await validateRegistry(base, skillNames, scripts, errors);

  return [...new Set(errors)];
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const errors = await validateAgentResources();

  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else {
    console.log("Agent resources are valid.");
  }
}
