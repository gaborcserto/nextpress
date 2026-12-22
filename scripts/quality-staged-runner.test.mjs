import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

function stagedRunnerFixture(t) {
  const cwd = fixture(t);
  const workspaces = [
    ".",
    "apps/admin",
    "apps/web",
    "apps/api",
    "packages/shared",
    "packages/db",
  ];

  for (const workspace of workspaces) {
    mkdirSync(path.join(cwd, workspace), { recursive: true });
    copyFileSync(
      path.join(root, workspace, "eslint.config.mjs"),
      path.join(cwd, workspace, "eslint.config.mjs"),
    );
  }

  mkdirSync(path.join(cwd, "scripts"));

  for (const name of [
    "check-staged.mjs",
    "test-readability.mjs",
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

  symlinkSync(
    path.join(root, "node_modules"),
    path.join(cwd, "node_modules"),
    "junction",
  );
  const files = [
    "apps/admin/src/components/example file.tsx",
    "apps/admin/src/lib/example.ts",
    "apps/web/src/components/example.tsx",
    "apps/api/src/example.ts",
    "packages/shared/src/example.ts",
    "scripts/example.mjs",
    "packages/db/generated/client.ts",
  ];
  const generatedSource = "debugger; export const generated={value:1}\n";

  for (const file of files) {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    let source = "export const example={value:1}\n";

    if (file.includes("generated/")) {
      source = generatedSource;
    } else if (file.endsWith(".tsx")) {
      source = "export const example=<div>Example</div>\n";
    }

    writeFileSync(path.join(cwd, file), source);
  }

  const run = (selected, verbose = false) =>
    spawnSync(
      process.execPath,
      [
        "scripts/check-staged.mjs",
        ...(verbose ? ["--verbose"] : []),
        ...selected.map((file) => path.join(cwd, file)),
      ],
      { cwd, encoding: "utf8" },
    );

  return { cwd, files, generatedSource, run };
}

test("staged runner uses owning configs across React, server, shared and root files", (t) => {
  const { cwd, files, generatedSource, run } = stagedRunnerFixture(t);
  const valid = run(files);
  assert.equal(valid.status, 0, valid.stdout + valid.stderr);
  writeFileSync(path.join(cwd, "package-lock.json"), "invalid content");

  for (const file of ["package-lock.json", files.at(-1)]) {
    const ignored = run([file]);
    assert.equal(ignored.status, 0, ignored.stdout + ignored.stderr);
  }

  const duplicate = run([files[0], files[0]]);
  assert.equal(duplicate.status, 0, duplicate.stdout + duplicate.stderr);
  assert.match(duplicate.stdout, /Inspected 1 source files/);
  assert.match(
    duplicate.stdout,
    /Staged checks: 1 files processed in \d+\.\d{2}s \(passed\)/,
  );
  assert.doesNotMatch(valid.stdout, /Finished in/);
  const detailed = run([files[0]], true);
  assert.equal(detailed.status, 0, detailed.stdout + detailed.stderr);
  assert.match(detailed.stdout, /Finished in/);
  assert.equal(
    readFileSync(path.join(cwd, files.at(-1)), "utf8"),
    generatedSource,
  );

  for (const file of files.slice(0, -1)) {
    assert.equal(
      readFileSync(path.join(cwd, file), "utf8"),
      file.endsWith(".tsx")
        ? "export const example = <div>Example</div>;\n"
        : "export const example = { value: 1 };\n",
    );
    writeFileSync(
      path.join(cwd, file),
      "debugger;\nexport const example = 1;\n",
    );
    const invalid = run([file]);
    assert.notEqual(invalid.status, 0, file);
    assert.match(invalid.stdout, /no-debugger/, file);
    assert.match(
      invalid.stdout,
      /Staged checks: 1 files processed in \d+\.\d{2}s \(failed\)/,
    );
  }

  writeFileSync(path.join(cwd, files[0]), "export const = ;");
  const formatterFailure = run([files[0]]);
  assert.notEqual(formatterFailure.status, 0);
  assert.match(
    formatterFailure.stdout,
    /Staged checks: 1 files processed in \d+\.\d{2}s \(failed\)/,
  );
  assert.match(
    formatterFailure.stdout + formatterFailure.stderr,
    /Formatting write failed/,
  );
});
