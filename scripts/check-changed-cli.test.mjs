import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import test from "node:test";

import { fixture, root } from "./quality-test-support.mjs";
import { format as formatReadability } from "./readability-core.mjs";

function cleanCheckout(t) {
  const cwd = fixture(t);
  mkdirSync(path.join(cwd, "scripts"));

  for (const name of [
    "check-changed.mjs",
    "affected-workspaces.mjs",
    "quality-files.mjs",
  ]) {
    copyFileSync(
      path.join(root, "scripts", name),
      path.join(cwd, "scripts", name),
    );
  }

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  git("init", "--quiet");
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

  return {
    cwd,
    git,
    output: path.join(cwd, "output"),
    base: git("rev-parse", "HEAD").trim(),
  };
}

function runCi({ cwd, output, git, baseSha = "" }, ...args) {
  return spawnSync(process.execPath, ["scripts/check-changed.mjs", ...args], {
    cwd,
    env: {
      ...process.env,
      BASE_SHA: baseSha,
      HEAD_SHA: git("rev-parse", "HEAD").trim(),
      GITHUB_EVENT_NAME: "push",
      GITHUB_OUTPUT: output,
    },
    encoding: "utf8",
  });
}

test("clean checkout emits the conservative full functional CI selection", (t) => {
  const { cwd, git, output } = cleanCheckout(t);
  const result = spawnSync(
    process.execPath,
    ["scripts/check-changed.mjs", "--ci"],
    {
      cwd,
      env: {
        ...process.env,
        BASE_SHA: "",
        HEAD_SHA: git("rev-parse", "HEAD").trim(),
        GITHUB_EVENT_NAME: "push",
        GITHUB_OUTPUT: output,
      },
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(output, "utf8"),
    "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\ne2e_groups=functional\n",
  );
});

test("clean checkout reports changed app and formatter selections without dependencies", (t) => {
  const { cwd, git, output, base } = cleanCheckout(t);
  mkdirSync(path.join(cwd, "apps/web/src"), { recursive: true });
  writeFileSync(
    path.join(cwd, "apps/web/package.json"),
    '{\n  "name": "web"\n}\n',
  );
  const sourceFile = "apps/web/src/example.ts";
  const source = "export const example={value:1}\n";
  writeFileSync(path.join(cwd, sourceFile), source);
  git("add", "apps/web");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "web change",
  );

  writeFileSync(output, "");
  assert.equal(runCi({ cwd, output, git, baseSha: base }, "--ci").status, 0);
  assert.equal(
    readFileSync(output, "utf8"),
    "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\ne2e_groups=functional\n",
  );

  for (const args of [
    ["--format-check", "--ci"],
    ["--format-check", "--files", sourceFile],
    ["--format", "--files", sourceFile],
  ]) {
    const missing = runCi({ cwd, output, git, baseSha: base }, ...args);
    assert.notEqual(missing.status, 0);
    assert.match(
      missing.stderr,
      /Oxfmt is required for formatting\. Run npm ci/,
    );
    assert.equal(readFileSync(path.join(cwd, sourceFile), "utf8"), source);
  }

  symlinkSync(
    path.join(root, "node_modules"),
    path.join(cwd, "node_modules"),
    "junction",
  );
  const drift = runCi(
    { cwd, output, git, baseSha: base },
    "--format-check",
    "--ci",
  );
  assert.notEqual(drift.status, 0);
  assert.match(drift.stderr, /Formatting check failed/);
  assert.equal(
    runCi(
      { cwd, output, git, baseSha: base },
      "--format",
      "--files",
      sourceFile,
    ).status,
    0,
  );
  assert.equal(
    readFileSync(path.join(cwd, sourceFile), "utf8"),
    "export const example = { value: 1 };\n",
  );
});

test("local and CI entry points reject committed format drift and base writes leave other files untouched", (t) => {
  const cwd = fixture(t);
  mkdirSync(path.join(cwd, "scripts"));

  for (const name of [
    "check-changed.mjs",
    "affected-workspaces.mjs",
    "quality-files.mjs",
  ]) {
    copyFileSync(
      path.join(root, "scripts", name),
      path.join(cwd, "scripts", name),
    );
  }

  symlinkSync(
    path.join(root, "node_modules"),
    path.join(cwd, "node_modules"),
    "junction",
  );
  const copiedFormatter = path.join(cwd, "scripts/quality-files.mjs");
  writeFileSync(
    copiedFormatter,
    formatReadability(readFileSync(copiedFormatter, "utf8"), copiedFormatter),
  );
  writeFileSync(path.join(cwd, ".gitignore"), "node_modules/\n");

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  git("init", "--quiet");
  assert.equal(
    path.resolve(git("rev-parse", "--show-toplevel").trim()),
    path.resolve(cwd),
  );
  writeFileSync(
    path.join(cwd, "untouched.ts"),
    "export const untouched={x:1}\n",
  );
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "initial",
  );
  const base = git("rev-parse", "HEAD").trim();
  writeFileSync(path.join(cwd, "new file.ts"), "export const changed={x:1}\n");
  git("add", "new file.ts");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "drift",
  );

  const run = (...args) =>
    spawnSync(process.execPath, ["scripts/check-changed.mjs", ...args], {
      cwd,
      env: {
        ...process.env,
        BASE_SHA: base,
        HEAD_SHA: git("rev-parse", "HEAD").trim(),
      },
      encoding: "utf8",
    });
  const full = run("--format-check", "--full");
  assert.notEqual(full.status, 0);
  assert.match(full.stdout, /untouched\.ts/);
  assert.notEqual(run("--format-check", "--base", base).status, 0);
  assert.notEqual(run("--format-check", "--ci").status, 0);
  assert.equal(run("--format", "--base", base).status, 0);
  assert.equal(run("--format-check", "--ci").status, 0);
  assert.equal(
    readFileSync(path.join(cwd, "untouched.ts"), "utf8"),
    "export const untouched={x:1}\n",
  );
});
