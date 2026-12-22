import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { selectChanges, selectCiChanges } from "./affected-workspaces.mjs";
import { ciOutputs, localChanges, turboFilters } from "./check-changed.mjs";

test("one application selects its directory", () => {
  assert.deepEqual(turboFilters(selectChanges(["apps/web/src/app/page.tsx"])), [
    "--filter=...{./apps/web}",
  ]);
});

test("Turbo expands shared package changes to dependent applications", () => {
  const require = createRequire(import.meta.url);
  const output = execFileSync(
    process.execPath,
    [
      require.resolve("turbo/bin/turbo"),
      "run",
      "lint",
      "--dry=json",
      ...turboFilters(selectChanges(["packages/shared/src/index.ts"])),
    ],
    { encoding: "utf8" },
  );
  const { packages } = JSON.parse(output);

  for (const name of ["@nextpress/shared", "@nextpress/db", "web", "admin"]) {
    assert.ok(packages.includes(name), name);
  }
});

for (const file of [
  "tsconfig.base.json",
  "package-lock.json",
  "package.json",
  "apps/unknown/index.ts",
  "scripts/new.mjs",
]) {
  test(`${file} falls back to full verification`, () =>
    assert.equal(selectChanges([file]).mode, "full"));
}

test("empty and documentation-only changes need no application tasks", () => {
  assert.equal(selectChanges([]).mode, "none");

  for (const file of [
    "README.md",
    "apps/web/README.md",
    "packages/db/README.md",
    "docs/development.md",
    "docs/images/architecture.svg",
  ]) {
    assert.equal(selectChanges([file]).mode, "none", file);
  }

  assert.equal(
    selectChanges(["README.md", "apps/web/src/app/page.tsx"]).mode,
    "affected",
  );
});

test("unknown documentation assets and executable docs configuration fail safe", () => {
  for (const file of ["docs/generator.mjs", ".github/workflows/ci.yml"]) {
    assert.equal(selectChanges([file]).mode, "full", file);
  }

  assert.equal(selectChanges([".agents/README.json"]).validateAgents, true);
});

for (const file of [
  "AGENTS.md",
  "CLAUDE.md",
  ".agents/README.md",
  ".agents/skills/nextpress-testing/SKILL.md",
]) {
  test(`${file} runs agent-resource validation without app selection`, () => {
    const selection = selectChanges([file]);
    assert.equal(selection.mode, "none");
    assert.equal(selection.validateAgents, true);
  });
}

test("agent instructions plus app source require both relevant validations", () => {
  const selection = selectChanges([
    "AGENTS.md",
    "apps/admin/src/components/example.tsx",
  ]);
  assert.equal(selection.mode, "affected");
  assert.equal(selection.validateAgents, true);
  assert.deepEqual(selection.directories, ["apps/admin"]);
});

test("renames and deletions preserve both affected workspaces", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-rename-"));

  const git = (...args) =>
    execFileSync("git", args, { cwd: directory, encoding: "utf8" });

  try {
    git("init", "--quiet");
    writeFileSync(path.join(directory, "old.ts"), "content");
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "fixture",
    );
    git("mv", "old.ts", "new.ts");
    assert.deepEqual(localChanges(git).sort(), ["new.ts", "old.ts"]);
    git("restore", "--staged", ".");
    git("add", "-A");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "rename fixture",
    );
    git("rm", "new.ts");
    assert.deepEqual(localChanges(git), ["new.ts"]);
    assert.deepEqual(
      turboFilters(selectChanges(["apps/admin/old.ts", "apps/web/new.ts"])),
      ["--filter=...{./apps/admin}", "--filter=...{./apps/web}"],
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("API changes select the API workspace without dependency installation", () => {
  assert.deepEqual(
    selectChanges(["apps/api/src/app/api/health/route.ts"]).directories,
    ["apps/api"],
  );
});

test("CI database integrations use the ownership-verifying runner in the API cwd", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );

  for (const family of ["content", "security"]) {
    assert.ok(
      workflow.includes(
        `working-directory: apps/api\n        run: npx tsx scripts/b04-postgres.ts ${family}`,
      ),
    );
  }

  assert.ok(!workflow.includes("createdb"));
  assert.ok(!workflow.includes("bootstrap:admin"));
});

const scenarios = [
  [
    "Admin unit test",
    [
      "apps/admin/src/features/content/PublicationDatePicker/publication-time.test.ts",
    ],
    "apps/admin",
    false,
    false,
  ],
  [
    "Admin component test",
    [
      "apps/admin/src/features/content/private-drafts/PrivateDraftBoundary.test.tsx",
    ],
    "apps/admin",
    false,
    false,
  ],
  [
    "Admin CSS",
    ["apps/admin/src/ui/components/TabStrip.module.css"],
    "apps/admin",
    true,
    false,
  ],
  [
    "Admin business logic",
    ["apps/admin/src/features/content/editor/useEditorSubmission.ts"],
    "apps/admin",
    true,
    true,
  ],
  [
    "Admin feature move with old and new paths",
    [
      "apps/admin/src/components/admin/Media/MediaBrowser.tsx",
      "apps/admin/src/features/media/MediaBrowser/MediaBrowser.tsx",
      "apps/admin/src/components/admin/SettingsScreen/SettingsTabs.module.css",
      "apps/admin/src/ui/components/TabStrip.module.css",
    ],
    "apps/admin",
    true,
    true,
  ],
  [
    "Web display component",
    ["apps/web/src/components/public-content/MediaGallery/GalleryEmpty.tsx"],
    "apps/web",
    true,
    false,
  ],
  [
    "Web rendering",
    ["apps/web/src/app/live-preview/page.tsx"],
    "apps/web",
    true,
    true,
  ],
  [
    "API mocked contract test",
    ["apps/api/src/lib/api/openapi.test.ts"],
    "apps/api",
    false,
    false,
  ],
  [
    "API service",
    ["apps/api/src/lib/services/content.ts"],
    "apps/api",
    true,
    true,
  ],
  [
    "authentication",
    ["apps/api/src/lib/auth/session.ts"],
    "apps/api",
    true,
    true,
  ],
  [
    "media upload",
    ["apps/api/src/app/api/admin/media/upload/route.ts"],
    "apps/api",
    true,
    true,
  ],
  ["DB schema", ["packages/db/prisma/schema.prisma"], "*", true, true],
  [
    "migration",
    ["packages/db/prisma/migrations/new/migration.sql"],
    "*",
    true,
    true,
  ],
  [
    "shared contract",
    ["packages/shared/src/index.ts"],
    "packages/shared",
    true,
    true,
  ],
  [
    "shared utility",
    ["packages/shared/src/time.ts"],
    "packages/shared",
    true,
    true,
  ],
  [
    "media UI primitive",
    ["packages/media-ui/src/MediaModal/MediaModal.tsx"],
    "packages/media-ui",
    true,
    true,
  ],
  ["root config", ["tsconfig.base.json"], "*", true, true],
  ["lockfile", ["package-lock.json"], "*", true, true],
  ["workflow", [".github/workflows/ci.yml"], "*", true, true],
  ["selector", ["scripts/check-changed.mjs"], "*", true, true],
  ["documentation", ["docs/development.md"], "", false, false],
  ["agent resource", ["AGENTS.md"], "", false, false],
  [
    "mixed test and source",
    ["apps/admin/src/ui/a.test.ts", "apps/api/src/lib/auth/session.ts"],
    "apps/admin apps/api",
    true,
    true,
  ],
  [
    "rename across workspaces",
    ["apps/admin/src/old.test.ts", "apps/web/src/new.ts"],
    "apps/admin apps/web",
    true,
    true,
  ],
  ["test configuration", ["apps/admin/vitest.config.mts"], "*", true, true],
  ["unknown workspace input", ["apps/admin/new-input.txt"], "*", true, true],
  [
    "unknown mixed with exempt test",
    ["unknown", "apps/admin/src/test.test.ts"],
    "*",
    true,
    true,
  ],
  ["empty comparison", [], "*", true, true],
];

for (const [name, files, directories, build, integration] of scenarios) {
  test(`CI scope for ${name}`, () => {
    assert.deepEqual(ciOutputs(selectCiChanges(files)), {
      scope: directories === "*" ? "full" : directories ? "affected" : "none",
      should_validate: Boolean(directories),
      should_validate_agents: Boolean(directories) || name === "agent resource",
      should_build: build,
      should_integrate: integration,
      turbo_filters:
        directories && directories !== "*"
          ? directories
              .split(" ")
              .map((directory) => `--filter=...{./${directory}}`)
              .join(" ")
          : directories === "*"
            ? "full"
            : "none",
    });
  });
}

test("CI selects E2E coverage conservatively by changed responsibility", () => {
  const scenarios = [
    ["documentation", ["docs/development.md"], ""],
    ["agent resources", [".agents/README.md"], ""],
    ["unit tests", ["apps/admin/src/posts/list.test.tsx"], ""],
    ["API unit tests", ["apps/api/src/routes/posts.test.ts"], ""],
    [
      "API integration tests",
      ["apps/api/src/routes/posts.integration.test.ts"],
      "functional",
    ],
    ["ordinary application", ["apps/admin/src/posts/list.tsx"], "smoke"],
    ["UI and CSS", ["apps/admin/src/posts/list.module.css"], "functional"],
    ["API", ["apps/api/src/routes/posts.ts"], "functional"],
    ["authentication", ["apps/admin/src/auth/session.ts"], "functional"],
    [
      "sign-in",
      ["apps/admin/src/features/sign-in/SignInForm.tsx"],
      "functional",
    ],
    ["database", ["packages/db/src/client.ts"], "functional"],
    ["shared runtime", ["packages/shared/src/index.ts"], "functional"],
    ["dependency", ["package-lock.json"], "functional"],
    ["E2E infrastructure", ["e2e/cms.spec.ts"], "functional"],
    [
      "mixed UI and API",
      ["apps/admin/src/posts/list.css", "apps/api/src/routes/posts.ts"],
      "functional",
    ],
    ["ambiguous input", ["apps/admin/new-config.txt"], "functional"],
    ["empty comparison", [], "functional"],
  ];

  for (const [name, files, expected] of scenarios) {
    assert.equal(selectCiChanges(files).e2eGroups.join(","), expected, name);
  }
});
