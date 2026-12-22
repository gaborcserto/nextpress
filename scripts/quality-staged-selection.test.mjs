import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";

import { fixture, root, runGitHook } from "./quality-test-support.mjs";

function preCommitFixture(t) {
  const cwd = fixture(t);

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const adminFiles = execFileSync(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
      "apps/admin",
    ],
    { cwd: root, encoding: "utf8" },
  )
    .split("\0")
    .filter((file) => file && existsSync(path.join(root, file)));
  const files = [
    ...adminFiles,
    ".gitignore",
    ".husky/pre-commit",
    "eslint.config.mjs",
    "lint-staged.config.mjs",
    "tsconfig.base.json",
    ...[
      "check-staged",
      "quality-files",
      "readability",
      "readability-core",
      "readability.test",
      "test-readability",
      "test-staged",
    ].map((name) => `scripts/${name}.mjs`),
  ];

  for (const file of files) {
    const destination = path.join(cwd, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(path.join(root, file), destination);
  }

  writeFileSync(path.join(cwd, "package.json"), '{"type":"module"}\n');
  symlinkSync(
    path.join(root, "node_modules"),
    path.join(cwd, "node_modules"),
    "junction",
  );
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
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import husky from "husky"; const error = husky(); if (error) throw new Error(error);',
    ],
    { cwd },
  );

  return { cwd, git };
}

test("pre-commit selects affected Vitest files and blocks a broken staged snapshot", async (t) => {
  const { cwd, git } = preCommitFixture(t);
  const component = "apps/admin/src/components/shell/NavItem/NavItem.tsx";
  const picker =
    "apps/admin/src/features/content/PublicationDatePicker/PublicationDatePicker";
  const pickerTest = `${picker}.test.tsx`;
  const cases = [
    { label: "component", file: component, expected: /NavItem\.test\.tsx/ },
    {
      label: "picker",
      file: `${picker}.tsx`,
      expected: /PublicationDatePicker\.test\.tsx/,
    },
    {
      label: "direct test",
      file: pickerTest,
      expected: /PublicationDatePicker\.test\.tsx/,
    },
    {
      label: "unrelated",
      file: "README.md",
      expected: /No Vitest projects affected/,
    },
    {
      label: "failure",
      file: pickerTest,
      expected: /fixture test must fail/,
      failing: true,
    },
    {
      label: "unstaged repair",
      file: pickerTest,
      expected: /Affected tests require the staged snapshot/,
      failing: true,
      repair: true,
    },
  ];

  for (const { label, file, expected, failing, repair } of cases) {
    const destination = path.join(cwd, file);
    const original =
      file === "README.md" ? "" : readFileSync(destination, "utf8");
    const change = failing
      ? '\nit("fixture test must fail", () => expect(1).toBe(2));\n'
      : "\n// Staged hook fixture.\n";
    writeFileSync(
      destination,
      original + (file === "README.md" ? "# Fixture\n" : change),
    );
    git("add", "--", file);

    if (label === "picker") {
      const plan = JSON.parse(
        execFileSync(
          process.execPath,
          ["scripts/test-staged.mjs", "--dry-run"],
          { cwd, encoding: "utf8" },
        ),
      );
      assert.deepEqual(
        plan.map(({ directory }) => directory),
        ["apps/admin"],
      );
      assert.ok(plan[0].related.includes(file));
      assert.equal(plan[0].fallback, undefined);
    }

    if (repair) {
      writeFileSync(destination, original);
    }

    const started = performance.now();
    const result = await runGitHook({ cwd });
    const output = stripVTControlCharacters(result.stdout + result.stderr);
    const selected = [
      ...output.matchAll(/^[^\S\n]*[✓❯] (src\/[^\r\n ]+)/gm),
    ].map((match) => match[1]);
    t.diagnostic(
      `${label}: ${((performance.now() - started) / 1000).toFixed(2)}s, ${selected.join(", ") || "no test files completed"}`,
    );
    assert.equal(result.status, failing ? 1 : 0, output);
    assert.match(output, expected);
    assert.match(output, /Staged checks: 1 files processed/);

    if (label === "picker") {
      assert.match(output, /PostForm\.test\.tsx/);
      assert.match(output, /PageForm\.test\.tsx/);
    }

    if (label === "direct test") {
      assert.deepEqual(selected, [
        "src/features/content/PublicationDatePicker/PublicationDatePicker.test.tsx",
      ]);
    }

    if (label === "unrelated" || repair) {
      assert.doesNotMatch(output, /RUN.*vitest|Test Files/);
    }

    if (file === "README.md") {
      git("rm", "--force", "--", file);
    } else {
      writeFileSync(destination, original);
      git("add", "--", file);
    }
  }
});
