import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";

import { formatFiles, reportFormatterOutput } from "./quality-files.mjs";
import { fixture, root, runGitHook } from "./quality-test-support.mjs";
import { format as formatReadability } from "./readability-core.mjs";

test("hook fixture times out with captured diagnostics and terminates its process tree", async (t) => {
  const cwd = fixture(t);
  execFileSync("git", ["init", "--quiet"], { cwd });
  writeFileSync(
    path.join(cwd, ".git/hooks/pre-commit"),
    "#!/bin/sh\nnode -e 'console.log(\"waiting for fixture\");setInterval(()=>{},1000)'\n",
    { mode: 0o755 },
  );
  await assert.rejects(
    runGitHook({ cwd, timeoutMs: 3000 }),
    /timed out after 3000ms[\s\S]*waiting for fixture/,
  );
});

function createLintStagedFixture(t) {
  const cwd = fixture(t);

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  mkdirSync(path.join(cwd, "scripts"));

  for (const name of [
    "check-staged.mjs",
    "test-readability.mjs",
    "test-staged.mjs",
    "quality-files.mjs",
    "readability.mjs",
    "readability-core.mjs",
    "readability.test.mjs",
  ]) {
    copyFileSync(
      path.join(root, "scripts", name),
      path.join(cwd, "scripts", name),
    );
  }

  copyFileSync(
    path.join(root, "lint-staged.config.mjs"),
    path.join(cwd, "lint-staged.config.mjs"),
  );
  writeFileSync(path.join(cwd, "package.json"), '{"type":"module"}');
  writeFileSync(
    path.join(cwd, "eslint.config.mjs"),
    'import config from "@nextpress/eslint-config/base"; export default config;',
  );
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
  git("init", "--quiet");
  mkdirSync(path.join(cwd, ".husky"));
  copyFileSync(
    path.join(root, ".husky/pre-commit"),
    path.join(cwd, ".husky/pre-commit"),
  );
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import husky from "husky"; const error = husky(); if (error) throw new Error(error);',
    ],
    { cwd },
  );
  assert.equal(
    path.resolve(git("rev-parse", "--show-toplevel").trim()),
    path.resolve(cwd),
  );
  const file = path.join(cwd, "file with spaces.mjs");
  const unrelated = path.join(cwd, "unrelated.mjs");
  mkdirSync(path.join(cwd, "packages/db/generated"), { recursive: true });
  copyFileSync(
    path.join(root, "packages/db/eslint.config.mjs"),
    path.join(cwd, "packages/db/eslint.config.mjs"),
  );
  const generated = path.join(cwd, "packages/db/generated/client.ts");
  const generatedSource = "debugger; export const generated={value:1}\n";
  writeFileSync(generated, generatedSource);
  writeFileSync(unrelated, "export const unrelated = 1;\n");
  writeFileSync(file, "export const x = 1;\n\n\n// original\n");
  git("add", ".");
  git(
    "-c",
    "core.hooksPath=.git/hooks",
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "-m",
    "fixture",
  );
  writeFileSync(file, "export const x={value:2}\n\n\n// original\n");
  git("add", "file with spaces.mjs");
  writeFileSync(
    file,
    "export const x={value:2}\n\n\n// unrelated unstaged note\ndebugger;\n",
  );
  writeFileSync(unrelated, "export const unrelated={untouched:2}\n");
  const plainEnvironment = { ...process.env, NO_COLOR: "1" };
  delete plainEnvironment.FORCE_COLOR;

  return {
    cwd,
    git,
    file,
    unrelated,
    generated,
    generatedSource,
    plainEnvironment,
  };
}

async function verifyStagedAndWorktreePreservation(context) {
  const {
    cwd,
    git,
    file,
    unrelated,
    generated,
    generatedSource,
    plainEnvironment,
  } = context;
  const success = await runGitHook({
    cwd,
    encoding: "utf8",
    env: plainEnvironment,
  });

  const successOutput = success.stdout + success.stderr;
  assert.equal(success.status, 0, successOutput);
  assert.ok(!successOutput.includes("\u001b["));
  const plainOutput = stripVTControlCharacters(successOutput);
  assert.match(plainOutput, /tests 12/);
  assert.match(plainOutput, /pass 12/);
  assert.match(plainOutput, /fail 0/);
  assert.equal(
    (
      plainOutput.match(
        /^\u2714 (?:separates|preserves|keeps|rejects) .+ \(.+\)$/gm,
      ) ?? []
    ).length,
    12,
  );
  assert.match(
    plainOutput,
    /\u2714 separates function values, named functions, methods, control flow and returns/,
  );
  assert.match(
    plainOutput,
    /\u2714 keeps value hooks and unidentifiable factory calls grouped/,
  );
  assert.match(
    successOutput,
    /Inspected 1 source files; 0 readability violations/,
  );
  assert.match(successOutput, /Check staged files/);
  assert.doesNotMatch(successOutput, /Finished in/);
  assert.match(
    plainOutput,
    /Staged checks: 1 files processed in \d+\.\d{2}s \(passed\)/,
  );
  assert.equal(readFileSync(generated, "utf8"), generatedSource);
  assert.equal(
    git("diff", "--cached", "--name-only").trim(),
    "file with spaces.mjs",
  );
  assert.equal(
    readFileSync(unrelated, "utf8"),
    "export const unrelated={untouched:2}\n",
  );
  assert.ok(readFileSync(file, "utf8").includes("// unrelated unstaged note"));
  const staged = git("show", ":file with spaces.mjs");
  assert.ok(staged.includes("// original"));
  assert.ok(!staged.includes("unrelated unstaged note"));
  assert.ok(!staged.includes("debugger"));
  assert.match(readFileSync(file, "utf8"), /debugger;/);
  assert.ok(staged.includes("value: 2"));
  // A lint failure must preserve both the staged version and unrelated worktree edits.
  writeFileSync(file, "if (true) debugger;\n\n// original\n");
  git("add", "file with spaces.mjs");
  writeFileSync(file, "if (true) debugger;\n\n// unrelated unstaged note\n");
  const beforeIndex = git("write-tree");
  const beforeWorktree = readFileSync(file, "utf8");

  const failure = await runGitHook({
    cwd,
    encoding: "utf8",
  });
  assert.notEqual(failure.status, 0);
  assert.match(
    stripVTControlCharacters(failure.stdout + failure.stderr),
    /\bcurly\b/,
  );
  assert.equal(git("write-tree"), beforeIndex);
  assert.equal(readFileSync(file, "utf8"), beforeWorktree);
  assert.ok(git("show", ":file with spaces.mjs").includes("debugger;"));
  assert.ok(readFileSync(file, "utf8").includes("// unrelated unstaged note"));
  writeFileSync(file, "export const colored = 1;\n");
  git("add", "file with spaces.mjs");
  const colorEnvironment = { ...process.env, FORCE_COLOR: "1" };
  delete colorEnvironment.NO_COLOR;
  delete colorEnvironment.NODE_DISABLE_COLORS;
  const colored = await runGitHook({
    cwd,
    encoding: "utf8",
    env: colorEnvironment,
  });

  const colorOutput = colored.stdout + colored.stderr;
  assert.equal(colored.status, 0, stripVTControlCharacters(colorOutput));
  assert.ok(colorOutput.includes("\u001b[32m\u2714 separates function values"));
  assert.ok(colorOutput.includes("\u001b[34m\u2139 tests 12"));
  assert.ok(colorOutput.includes("\u001b[34m\u2139 pass 12"));
  const violation =
    "export const ready = true;\nif (ready) console.log(ready);\n";
  writeFileSync(file, violation + "\n// original\n");
  git("add", "file with spaces.mjs");
  writeFileSync(file, violation + "\n// unrelated unstaged note\n");
  const readabilityIndex = git("write-tree");
  const readabilityWorktree = readFileSync(file, "utf8");

  const readabilityFailure = await runGitHook({
    cwd,
    encoding: "utf8",
  });
  assert.notEqual(readabilityFailure.status, 0);
  assert.match(
    readabilityFailure.stdout + readabilityFailure.stderr,
    /1 readability violations in 1 files/,
  );
  assert.equal(git("write-tree"), readabilityIndex);
  assert.equal(readFileSync(file, "utf8"), readabilityWorktree);
  assert.match(
    stripVTControlCharacters(
      readabilityFailure.stdout + readabilityFailure.stderr,
    ),
    /pass 12/,
  );
  assert.doesNotMatch(
    readabilityFailure.stdout + readabilityFailure.stderr,
    /readability\/spacing/,
  );
}

async function verifyLintStagedReportingAndBatches(context) {
  const { cwd, git, file, plainEnvironment } = context;
  const colorEnvironment = { ...process.env, FORCE_COLOR: "1" };
  delete colorEnvironment.NO_COLOR;
  delete colorEnvironment.NODE_DISABLE_COLORS;
  writeFileSync(file, "export const clean = 1;\n");
  git("add", "file with spaces.mjs");
  const testFile = path.join(cwd, "scripts/readability.test.mjs");
  writeFileSync(
    testFile,
    readFileSync(testFile, "utf8") +
      '\ntest("fixture-only test failure", () => assert.fail("expected fixture failure"));\n',
  );
  const testFailure = await runGitHook({
    cwd,
    encoding: "utf8",
    env: colorEnvironment,
  });
  assert.notEqual(testFailure.status, 0);
  const failureOutput = stripVTControlCharacters(
    testFailure.stdout + testFailure.stderr,
  );
  assert.match(failureOutput, /fixture-only test failure/);
  assert.match(failureOutput, /fail 1/);
  assert.doesNotMatch(failureOutput, /Oxfmt formatting/);
  // Keep a low argument limit to prove native tasks receive the complete file list.
  writeFileSync(
    testFile,
    readFileSync(path.join(root, "scripts/readability.test.mjs"), "utf8"),
  );
  const hookFile = path.join(cwd, ".husky/pre-commit");
  writeFileSync(
    hookFile,
    readFileSync(hookFile, "utf8").replace(
      "lint-staged --verbose",
      "lint-staged --verbose --max-arg-length 4000 --concurrent false",
    ),
  );
  const largeFiles = Array.from(
    { length: 80 },
    (_, index) =>
      `large file ${String(index).padStart(3, "0")}-${"x".repeat(64)}.mjs`,
  );

  for (const [index, name] of largeFiles.entries()) {
    writeFileSync(
      path.join(cwd, name),
      `export const value={index:${index}}\n`,
    );
  }

  writeFileSync(path.join(cwd, "large style.css"), ".example{color:red}\n");
  writeFileSync(path.join(cwd, "large config.json"), '{"example":true}');
  git("add", "--", ...largeFiles, "large style.css", "large config.json");
  writeFileSync(
    file,
    "export const clean = 1;\n// preserved unstaged comment\n",
  );
  const batched = await runGitHook({
    cwd,
    encoding: "utf8",
    env: plainEnvironment,
  });

  const batchedOutput = stripVTControlCharacters(
    batched.stdout + batched.stderr,
  );
  assert.equal(batched.status, 0, batchedOutput);
  assert.equal(
    (batchedOutput.match(/tests 12/g) ?? []).length,
    1,
    batchedOutput,
  );
  const inspectedBatches = [
    ...batchedOutput.matchAll(
      /Inspected (\d+) source files; 0 readability violations/g,
    ),
  ];
  assert.equal(inspectedBatches.length, 1, batchedOutput);
  assert.equal((batchedOutput.match(/\[check:staged\]/g) ?? []).length, 1);
  assert.equal((batchedOutput.match(/Staged checks:/g) ?? []).length, 1);
  assert.match(
    batchedOutput,
    /Staged checks: 83 files processed in \d+\.\d{2}s \(passed\)/,
  );
  assert.doesNotMatch(batchedOutput, /Finished in/);
  assert.equal(
    inspectedBatches.reduce((sum, match) => sum + Number(match[1]), 0),
    81,
  );

  for (const [index, name] of largeFiles.entries()) {
    assert.equal(
      git("show", `:${name}`),
      `export const value = { index: ${index} };\n`,
    );
  }

  assert.match(readFileSync(file, "utf8"), /preserved unstaged comment/);
  assert.doesNotMatch(
    git("show", ":file with spaces.mjs"),
    /preserved unstaged comment/,
  );
  const defaultHook = readFileSync(hookFile, "utf8");
  writeFileSync(
    hookFile,
    defaultHook.replace(
      "lint-staged --verbose",
      "lint-staged --verbose --debug",
    ),
  );
  const detailedHook = await runGitHook({
    cwd,
    encoding: "utf8",
    env: plainEnvironment,
  });

  const detailedOutput = stripVTControlCharacters(
    detailedHook.stdout + detailedHook.stderr,
  );
  assert.equal(detailedHook.status, 0, detailedOutput);
  assert.ok(
    (detailedOutput.match(/Finished in/g) ?? []).length > 1,
    detailedOutput,
  );
  assert.equal(
    (detailedOutput.match(/Inspected \d+ source files/g) ?? []).length,
    1,
  );
  assert.equal((detailedOutput.match(/Staged checks:/g) ?? []).length, 1);
  writeFileSync(hookFile, defaultHook);
  const lastFile = largeFiles.at(-1);
  const lastPath = path.join(cwd, lastFile);
  const invalidSource =
    "export const value = 1;\nexport const callback = () => value;\n";
  writeFileSync(lastPath, invalidSource);
  git("add", "--", lastFile);
  writeFileSync(lastPath, invalidSource + "// preserved unstaged tail\n");
  const batchIndex = git("write-tree");
  const batchWorktree = readFileSync(lastPath, "utf8");

  const rejectedBatch = await runGitHook({
    cwd,
    encoding: "utf8",
    env: plainEnvironment,
  });

  const rejectedOutput = stripVTControlCharacters(
    rejectedBatch.stdout + rejectedBatch.stderr,
  );
  assert.notEqual(rejectedBatch.status, 0);
  assert.equal(
    (rejectedOutput.match(/tests 12/g) ?? []).length,
    1,
    rejectedOutput,
  );
  assert.match(rejectedOutput, /1 readability violations in 1 files/);
  assert.match(
    rejectedOutput,
    /Staged checks: 83 files processed in \d+\.\d{2}s \(failed\)/,
  );
  assert.equal(
    (rejectedOutput.match(/Inspected \d+ source files/g) ?? []).length,
    1,
    rejectedOutput,
  );
  assert.match(
    rejectedOutput,
    /Inspected 81 source files; 1 readability violations in 1 files/,
  );
  assert.equal(git("write-tree"), batchIndex);
  assert.equal(readFileSync(lastPath, "utf8"), batchWorktree);
  assert.match(readFileSync(file, "utf8"), /preserved unstaged comment/);
}

test("lint-staged preserves partial unstaged edits and handles paths with spaces", async (t) => {
  const context = createLintStagedFixture(t);
  await verifyStagedAndWorktreePreservation(context);
  await verifyLintStagedReportingAndBatches(context);
});
test("staged formatter output hides only successful timing lines and retains diagnostics", (t) => {
  const progress = "Finished in 3ms on 20 files using 16 threads.";
  const messages = [];
  reportFormatterOutput(
    {
      stdout:
        "\u001b[32m" + progress + "\u001b[39m\nWarning: example warning\n",
      stderr: "stderr warning\n",
      status: 0,
    },
    { log: (message) => messages.push(message) },
  );
  assert.doesNotMatch(messages.join("\n"), /Finished in/);
  assert.match(messages.join("\n"), /Warning: example warning/);
  assert.match(messages.join("\n"), /stderr warning/);
  const detailed = [];
  reportFormatterOutput(
    { stdout: progress, stderr: "", status: 0 },
    { verbose: true, log: (message) => detailed.push(message) },
  );
  assert.equal(detailed[0], progress);
  const failure = [];
  reportFormatterOutput(
    { stdout: progress, stderr: "error details", status: 1 },
    { log: (message) => failure.push(message) },
  );
  assert.equal(failure[0], progress);
  assert.equal(failure[1], "error details");
  const cwd = fixture(t);
  writeFileSync(path.join(cwd, "bad.ts"), "export const = ;");
  const errors = [];
  assert.throws(
    () =>
      formatFiles(["bad.ts"], {
        cwd,
        write: true,
        log: (message) => errors.push(message),
      }),
    /write failed/,
  );
  assert.match(errors.join("\n"), /bad.ts/);
});
