import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { validateAgentResources } from "./validate-agent-resources.mjs";

async function fixture(t, { bom = false } = {}) {
  const skill = "example";
  const root = await mkdtemp(path.join(os.tmpdir(), "agents-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, ".agents/skills", skill), { recursive: true });
  await mkdir(path.join(root, ".agents/workflows"), { recursive: true });
  await writeFile(
    path.join(root, "package.json"),
    JSON.stringify({ scripts: { lint: "true" } }),
  );
  await writeFile(
    path.join(root, "AGENTS.md"),
    "See [.agents/README.md](.agents/README.md)",
  );
  await writeFile(
    path.join(root, ".agents/README.md"),
    `- \`skills/${skill}/SKILL.md\`\n- \`workflows/change.md\`\n- npm run lint`,
  );
  await writeFile(path.join(root, ".agents/workflows/change.md"), "");
  const prefix = bom ? "\uFEFF" : "";
  await writeFile(
    path.join(root, `.agents/skills/${skill}/SKILL.md`),
    `${prefix}---\nname: ${skill}\ndescription: Example skill.\n---\nSee [root](../../../AGENTS.md) and npm run lint.`,
  );

  return root;
}

test("accepts BOM-free skill frontmatter", async (t) => {
  const root = await fixture(t);

  assert.deepEqual(await validateAgentResources(root), []);
});

test("accepts actual UTF-8 BOM before valid skill frontmatter", async (t) => {
  const root = await fixture(t, { bom: true });

  assert.deepEqual(await validateAgentResources(root), []);
});

test("reports invalid metadata, missing links, and unknown scripts", async (t) => {
  const root = await fixture(t);

  await writeFile(
    path.join(root, ".agents/skills/example/SKILL.md"),
    "---\nname: wrong\ndescription: ok\n---\n[missing](missing.md) npm run nope",
  );
  const errors = await validateAgentResources(root);
  assert.ok(errors.some((error) => error.includes("must match directory")));
  assert.ok(errors.some((error) => error.includes("missing local reference")));
  assert.ok(
    errors.some((error) => error.includes("unknown root npm script nope")),
  );
});

test("reports skill directories missing from the registry", async (t) => {
  const root = await fixture(t);
  const unregistered = path.join(root, ".agents/skills/unlisted");

  await mkdir(unregistered);
  await writeFile(
    path.join(unregistered, "SKILL.md"),
    "---\nname: unlisted\ndescription: Unlisted skill.\n---\n",
  );
  const errors = await validateAgentResources(root);

  assert.deepEqual(errors, [
    ".agents/README.md: skill unlisted is not registered",
  ]);
});

test("validates workflow contents, nested references and Claude imports", async (t) => {
  const root = await fixture(t);

  await writeFile(
    path.join(root, ".agents/workflows/change.md"),
    "[missing](absent.md) npm run missing:workflow",
  );
  await mkdir(path.join(root, ".agents/skills/example/references"));
  await writeFile(
    path.join(root, ".agents/skills/example/references/detail.md"),
    "[invalid](absent.md) npm run missing:reference",
  );
  await writeFile(path.join(root, "CLAUDE.md"), "@absent.md\n");
  const errors = await validateAgentResources(root);

  for (const fragment of [
    "missing:workflow",
    "missing:reference",
    "CLAUDE.md: missing local reference absent.md",
    "change.md: missing local reference absent.md",
  ]) {
    assert.ok(
      errors.some((error) => error.includes(fragment)),
      fragment,
    );
  }

  await writeFile(path.join(root, "CLAUDE.md"), "@AGENTS.md\n");
  assert.ok(
    !(await validateAgentResources(root)).some((error) =>
      error.startsWith("CLAUDE.md:"),
    ),
  );
});

test("accepts same-file and cross-file anchors that match target headings", async (t) => {
  const root = await fixture(t);

  await mkdir(path.join(root, ".agents/skills/example/references"));
  await writeFile(
    path.join(root, ".agents/skills/example/references/detail.md"),
    "## Review: signals\n\n```md\n# Not a heading\n```\n",
  );
  await writeFile(
    path.join(root, ".agents/skills/example/SKILL.md"),
    "---\nname: example\ndescription: Example skill.\n---\n## Local section\n[detail](references/detail.md#review-signals) [self](#local-section) [same](#local-section)",
  );

  assert.deepEqual(await validateAgentResources(root), []);
});

test("reports anchors that match no target heading, including headings inside code fences", async (t) => {
  const root = await fixture(t);

  await mkdir(path.join(root, ".agents/skills/example/references"));
  await writeFile(
    path.join(root, ".agents/skills/example/references/detail.md"),
    "## Review signals\n\n```md\n# Not a heading\n```\n",
  );
  await writeFile(
    path.join(root, ".agents/skills/example/SKILL.md"),
    "---\nname: example\ndescription: Example skill.\n---\n[stale](references/detail.md#renamed-section) [fenced](references/detail.md#not-a-heading) [self](#absent-section)",
  );

  const errors = (await validateAgentResources(root)).map((error) =>
    error.replaceAll("\\", "/"),
  );

  assert.deepEqual(errors, [
    ".agents/skills/example/SKILL.md: missing anchor references/detail.md#renamed-section",
    ".agents/skills/example/SKILL.md: missing anchor references/detail.md#not-a-heading",
    ".agents/skills/example/SKILL.md: missing anchor #absent-section",
  ]);
});
