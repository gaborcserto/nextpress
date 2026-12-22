import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { selectChanges, selectCiChanges } from "./affected-workspaces.mjs";
import {
  ciChanges,
  ciOutputs,
  localChanges,
  turboFilters,
} from "./check-changed.mjs";

test("CI installs dependencies before formatting and keeps detection dependency-free", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const detection = workflow.split("  changes:")[1].split("  validate:")[0];
  assert.ok(detection.includes("run: node scripts/check-changed.mjs --ci"));
  assert.ok(!detection.includes("npm ci"));
  const validation = workflow
    .split("  validate:")[1]
    .split("  quality-gates:")[0];
  const install = validation.indexOf("run: npm ci");
  const format = validation.indexOf("run: npm run format:check");
  assert.ok(install !== -1 && format > install);
});

test("base selection includes committed branch work alongside local changes", () => {
  const calls = [];

  const runGit = (...args) => {
    calls.push(args);

    if (args[0] === "merge-base") {
      return "ancestor\n";
    }

    if (args.includes("ancestor")) {
      return "apps/admin/committed.ts\0";
    }

    if (args.includes("--cached")) {
      return "apps/web/staged.ts\0";
    }

    return "";
  };
  assert.deepEqual(localChanges(runGit, "origin/master").sort(), [
    "apps/admin/committed.ts",
    "apps/web/staged.ts",
  ]);
  assert.ok(
    calls.some((args) => args.join(" ") === "merge-base HEAD origin/master"),
  );
  assert.throws(
    () =>
      localChanges(() => {
        throw new Error("Git failed");
      }),
    /Git failed/,
  );
});

test("CI empty revision diff conservatively selects full verification", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-ci-"));
  const output = path.join(directory, "output");

  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
    // HEAD-to-HEAD exercises the conservative empty CI diff fallback.
    execFileSync(process.execPath, ["scripts/check-changed.mjs", "--ci"], {
      env: {
        ...process.env,
        BASE_SHA: head,
        HEAD_SHA: head,
        GITHUB_EVENT_NAME: "push",
        GITHUB_OUTPUT: output,
      },
    });
    assert.equal(
      readFileSync(output, "utf8"),
      "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\ne2e_groups=functional\n",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("nightly can distinguish a successfully compared unchanged revision from missing history", () => {
  const directory = mkdtempSync(
    path.join(tmpdir(), "nextpress-nightly-empty-"),
  );
  const output = path.join(directory, "output");

  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
    execFileSync(process.execPath, ["scripts/check-changed.mjs", "--ci"], {
      env: {
        ...process.env,
        BASE_SHA: head,
        HEAD_SHA: head,
        GITHUB_EVENT_NAME: "schedule",
        GITHUB_OUTPUT: output,
        NIGHTLY_E2E: "1",
      },
    });

    assert.match(readFileSync(output, "utf8"), /scope=none\n/);
    assert.match(readFileSync(output, "utf8"), /e2e_groups=\n/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CI revision selection emits the local workspace filters", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-ci-filters-"));
  const output = path.join(directory, "output");

  try {
    const base = execFileSync("git", ["rev-parse", "HEAD^"], {
      encoding: "utf8",
    }).trim();
    const files = execFileSync(
      "git",
      ["diff", "--name-only", "--no-renames", "-z", base, "HEAD"],
      { encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean);
    const expected = {
      ...ciOutputs(selectCiChanges(files)),
      e2e_groups: selectCiChanges(files).e2eGroups.join(","),
    };
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();

    execFileSync(process.execPath, ["scripts/check-changed.mjs", "--ci"], {
      env: {
        ...process.env,
        BASE_SHA: base,
        HEAD_SHA: head,
        GITHUB_EVENT_NAME: "push",
        GITHUB_OUTPUT: output,
      },
    });
    assert.equal(
      readFileSync(output, "utf8"),
      Object.entries(expected)
        .map(([key, value]) => `${key}=${value}\n`)
        .join(""),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CI empty diff, unavailable detection and explicit override select full verification", () => {
  assert.equal(selectChanges([], { emptyIsFull: true }).mode, "full");
  assert.equal(selectChanges([], { full: true }).mode, "full");
  assert.deepEqual(
    turboFilters(selectChanges(["apps/web/page.tsx"], { full: true })),
    [],
  );
});

test("Git collection includes staged, unstaged and untracked paths, including spaces", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-changes-"));

  const git = (...args) =>
    execFileSync("git", args, { cwd: directory, encoding: "utf8" });

  try {
    git("init", "--quiet");
    writeFileSync(path.join(directory, "staged.ts"), "initial");
    git("add", ".");
    // Changing the same staged file must not hide either version's path.
    writeFileSync(path.join(directory, "staged.ts"), "updated");
    writeFileSync(path.join(directory, "untracked file.ts"), "new");
    writeFileSync(path.join(directory, ".gitignore"), "ignored.ts\n");
    git("add", ".gitignore");
    writeFileSync(path.join(directory, "ignored.ts"), "ignored");
    assert.deepEqual(localChanges(git).sort(), [
      ".gitignore",
      "staged.ts",
      "untracked file.ts",
    ]);
    // Even when unstaged content restores HEAD, the index still needs checking.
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
    writeFileSync(path.join(directory, "staged.ts"), "staged change");
    git("add", "staged.ts");
    writeFileSync(path.join(directory, "staged.ts"), "initial");
    assert.ok(localChanges(git).includes("staged.ts"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CI invalid base emits full verification outputs", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-fallback-"));
  const output = path.join(directory, "output");

  try {
    execFileSync(process.execPath, ["scripts/check-changed.mjs", "--ci"], {
      env: {
        ...process.env,
        BASE_SHA: "invalid-revision",
        HEAD_SHA: execFileSync("git", ["rev-parse", "HEAD"], {
          encoding: "utf8",
        }).trim(),
        GITHUB_EVENT_NAME: "push",
        GITHUB_OUTPUT: output,
      },
    });
    assert.equal(
      readFileSync(output, "utf8"),
      "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\ne2e_groups=functional\n",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("push and synthetic PR comparisons retain the whole endpoint change across merges", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "nextpress-ci-merge-"));

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

  const commit = (file) => {
    writeFileSync(path.join(cwd, file), file);
    git("add", file);
    git("commit", "--quiet", "-m", file);

    return git("rev-parse", "HEAD").trim();
  };

  try {
    git("init", "--quiet", "--initial-branch=base");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.invalid");
    const ancestor = commit("origin.ts");
    git("switch", "--quiet", "-c", "topic");
    commit("first.ts");
    const topic = commit("second.ts");
    git("switch", "--quiet", "base");
    const base = commit("base-only.ts");

    assert.deepEqual(
      ciChanges(git, {
        BASE_SHA: topic,
        HEAD_SHA: base,
        GITHUB_EVENT_NAME: "push",
      }).sort(),
      ["base-only.ts", "first.ts", "second.ts"],
    );

    git("merge", "--quiet", "--no-ff", "topic", "-m", "synthetic PR merge");
    const head = git("rev-parse", "HEAD").trim();
    const env = {
      BASE_SHA: base,
      HEAD_SHA: head,
      GITHUB_EVENT_NAME: "pull_request",
    };

    assert.deepEqual(ciChanges(git, env).sort(), ["first.ts", "second.ts"]);
    assert.equal(ciChanges(git, { ...env, BASE_SHA: ancestor }), null);
    assert.deepEqual(
      ciChanges(git, {
        BASE_SHA: ancestor,
        HEAD_SHA: head,
        GITHUB_EVENT_NAME: "push",
      }).sort(),
      ["base-only.ts", "first.ts", "second.ts"],
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
