import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

import { ciChanges } from "./check-changed.mjs";

test("CI distinguishes unavailable revision history from a selector failure", () => {
  const head = "a".repeat(40);
  const base = "b".repeat(40);
  const env = {
    HEAD_SHA: head,
    BASE_SHA: base,
    GITHUB_EVENT_NAME: "pull_request",
  };

  const git = (command, ...args) => {
    if (command === "diff") {
      throw new Error("diff failed");
    }

    return args[0] === "HEAD" ? head : base;
  };

  assert.equal(ciChanges(git, { ...env, BASE_SHA: "" }), null);
  assert.equal(
    ciChanges(
      (...args) => (args.includes(`${head}^1`) ? "" : git(...args)),
      env,
    ),
    null,
  );
  assert.throws(() => ciChanges(git, env), /diff failed/);
  assert.throws(
    () => ciChanges(git, { ...env, HEAD_SHA: base }),
    /does not match/,
  );
});

test("Quality Gates rejects missing scope, malformed outputs and non-successful required jobs", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const gates = workflow.split("  quality-gates:")[1];
  assert.match(gates, /if: always\(\)/);

  for (const job of [
    "changes",
    "validate",
    "validate-agent-resources",
    "dependency-audit",
  ]) {
    assert.ok(gates.includes(`      - ${job}`));
  }

  const script = gates.split("        run: |")[1].replace(/^ {10}/gm, "");
  const shell =
    process.platform === "win32"
      ? execFileSync("git", ["var", "GIT_SHELL_PATH"], {
          encoding: "utf8",
        }).trim()
      : "bash";
  const valid = {
    CHANGES_RESULT: "success",
    AUDIT_RESULT: "success",
    AGENT_REQUIRED: "true",
    AGENT_RESULT: "success",
    VALIDATE_REQUIRED: "true",
    VALIDATE_RESULT: "success",
    E2E_REQUIRED: "true",
    E2E_RESULT: "success",
    E2E_GROUPS: "smoke",
    SCOPE: "affected",
    BUILD_REQUIRED: "false",
    INTEGRATION_REQUIRED: "false",
    TURBO_FILTERS: "--filter=...{./apps/admin}",
  };
  const docs = {
    SCOPE: "none",
    VALIDATE_REQUIRED: "false",
    VALIDATE_RESULT: "skipped",
    E2E_REQUIRED: "false",
    E2E_RESULT: "skipped",
    E2E_GROUPS: "",
    AGENT_REQUIRED: "false",
    AGENT_RESULT: "skipped",
    TURBO_FILTERS: "none",
  };
  const cases = [
    [0, {}],
    [0, docs],
    [0, { ...docs, AGENT_REQUIRED: "true", AGENT_RESULT: "success" }],
    [
      0,
      {
        SCOPE: "full",
        TURBO_FILTERS: "full",
        BUILD_REQUIRED: "true",
        INTEGRATION_REQUIRED: "true",
      },
    ],
    [1, { ...docs, VALIDATE_RESULT: "success" }],
    [1, { ...docs, E2E_RESULT: "failure" }],
    [1, { ...docs, E2E_REQUIRED: "true", E2E_RESULT: "skipped" }],
    [1, { ...docs, AGENT_RESULT: "cancelled" }],
    [1, { ...docs, BUILD_REQUIRED: "true" }],
    [1, { BUILD_REQUIRED: "" }],
    [1, { INTEGRATION_REQUIRED: "yes" }],
    [1, { SCOPE: "" }],
    [1, { VALIDATE_REQUIRED: "" }],
    [1, { AGENT_REQUIRED: "" }],
    [1, { TURBO_FILTERS: "" }],
    [1, { TURBO_FILTERS: "--filter=unknown" }],
    ...[
      "CHANGES_RESULT",
      "AUDIT_RESULT",
      "AGENT_RESULT",
      "VALIDATE_RESULT",
      "E2E_RESULT",
    ].flatMap((job) =>
      ["failure", "cancelled", "skipped", ""].map((result) => [
        1,
        { [job]: result },
      ]),
    ),
  ];

  for (const [status, overrides] of cases) {
    const env = { ...valid, ...overrides };
    const result = spawnSync(shell, ["-c", script], {
      env: { ...process.env, ...env },
      encoding: "utf8",
    });

    assert.ifError(result.error);
    assert.equal(result.status, status, JSON.stringify(env));
  }
});

test("workflow scopes live setup, keeps coverage and assigns a single owner for agent checks", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(workflow, /\n {4}services:/);
  assert.equal(
    workflow.match(/run: npm run agents:validate && npm run agents:test/g)
      ?.length,
    1,
  );
  assert.match(workflow, /tasks=\(typecheck test:coverage\)/);
  assert.match(
    workflow,
    /if \[\[ "\$BUILD_REQUIRED" == "true" \]\]; then\s+tasks\+=\(build\)/,
  );

  for (const name of [
    "Validate Prisma schema",
    "Prepare generated client for guarded rehearsals",
    "Install Playwright Chromium for authenticated integration tests",
    "Validate isolated backend transactions",
    "Validate isolated authentication lifecycle",
  ]) {
    assert.ok(
      workflow.includes(
        `- name: ${name}\n        if: needs.changes.outputs.should_integrate == 'true'`,
      ),
      name,
    );
  }
});

test("release and extended workflow events preserve their full and selectable regressions", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const extended = readFileSync(
    new URL("../.github/workflows/e2e-extended.yml", import.meta.url),
    "utf8",
  );

  assert.match(workflow, /tags:\s*\n\s*- "v\*"/);
  assert.match(workflow, /run: npm run test:e2e:full/);
  assert.match(
    workflow,
    /github\.event_name == 'pull_request'[\s\S]*run: npm run test:e2e:functional/,
  );
  assert.match(
    workflow,
    /github\.event_name == 'push'[\s\S]*run: npm run test:e2e/,
  );
  assert.match(
    workflow,
    /needs\.changes\.outputs\.e2e_groups != '' \|\| startsWith/,
  );
  assert.match(extended, /schedule:/);
  assert.match(extended, /cron: "0 2 \* \* \*"/);
  assert.match(extended, /cron: "17 2 \* \* 1"/);
  assert.match(extended, /steps\.previous\.outputs\.conclusion == 'success'/);
  assert.match(extended, /date -u \+%u/);
  assert.match(extended, /continue-on-error: true/);
  assert.match(extended, /cancel-in-progress: false/);
  assert.match(extended, /actions: read/);
  assert.match(extended, /workflow_dispatch:/);

  for (const group of [
    "full",
    "cross-browser",
    "responsive",
    "visual",
    "functional",
  ]) {
    assert.ok(extended.includes(`          - ${group}`), group);
  }
});
