import { ESLint } from "eslint";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { format } from "oxfmt";

import {
  FormatterFailure,
  formatFiles,
  reportFormatterOutput,
} from "./quality-files.mjs";
import { format as formatReadability } from "./readability-core.mjs";
import { projectTests } from "./test-staged.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

function runGitHook({ cwd, env = process.env, timeoutMs = 120_000 }) {
  return new Promise((resolve, reject) => {
    const environment = { ...env };
    delete environment.NODE_TEST_CONTEXT;
    const child = spawn("git", ["hook", "run", "pre-commit"], {
      cwd,
      env: environment,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    const timeout = setTimeout(() => {
      if (process.platform === "win32" && child.pid) {
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          timeout: 5000,
        });
      } else if (child.pid) {
        process.kill(-child.pid, "SIGKILL");
      }

      child.stdout.destroy();
      child.stderr.destroy();
      reject(
        new Error(
          `Git hook fixture timed out after ${timeoutMs}ms\n${stdout}\n${stderr}`,
        ),
      );
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (status) => {
      clearTimeout(timeout);
      resolve({ status, stdout, stderr });
    });
  });
}

const config = JSON.parse(
  readFileSync(new URL("../.oxfmtrc.json", import.meta.url), "utf8"),
);

function fixture(t) {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-quality-"));
  t.after(() => {
    assert.ok(directory.startsWith(path.resolve(tmpdir()) + path.sep));
    rmSync(directory, { recursive: true, force: true });
  });
  writeFileSync(path.join(directory, ".oxfmtrc.json"), JSON.stringify(config));

  return directory;
}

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

test("formatter rejects drift, writes only selected paths with spaces, ignores generated files and is stable", (t) => {
  const cwd = fixture(t);
  const source = "export const value={a:1}\n";

  for (const file of ["selected file.ts", "untouched.ts"]) {
    writeFileSync(path.join(cwd, file), source);
  }

  mkdirSync(path.join(cwd, "generated"));
  writeFileSync(path.join(cwd, "generated/client.ts"), source);
  assert.throws(
    () => formatFiles(["selected file.ts"], { cwd }),
    /check failed/,
  );
  assert.equal(
    readFileSync(path.join(cwd, "selected file.ts"), "utf8"),
    source,
  );
  formatFiles(["selected file.ts", "generated/client.ts", "deleted.ts"], {
    cwd,
    write: true,
  });
  const once = readFileSync(path.join(cwd, "selected file.ts"), "utf8");
  formatFiles(["selected file.ts"], { cwd, write: true });
  formatFiles(["selected file.ts"], { cwd });
  assert.equal(readFileSync(path.join(cwd, "selected file.ts"), "utf8"), once);
  assert.equal(readFileSync(path.join(cwd, "untouched.ts"), "utf8"), source);
  assert.equal(
    readFileSync(path.join(cwd, "generated/client.ts"), "utf8"),
    source,
  );
  assert.deepEqual(formatFiles([], { cwd, write: true }), []);
});

test("formatter skips lockfiles and ignored files while checking eligible files", (t) => {
  const cwd = fixture(t);
  mkdirSync(path.join(cwd, "generated"));
  writeFileSync(path.join(cwd, ".gitignore"), "ignored.json\n");
  writeFileSync(path.join(cwd, ".prettierignore"), "also-ignored.json\n");
  const ignored = [
    "package-lock.json",
    "generated/client.ts",
    "ignored.json",
    "also-ignored.json",
  ];

  for (const file of ignored) {
    writeFileSync(path.join(cwd, file), "invalid content");
    assert.deepEqual(formatFiles([file], { cwd, write: true }), []);
    assert.deepEqual(formatFiles([file], { cwd }), []);
  }

  writeFileSync(path.join(cwd, "source.ts"), "export const value={a:1}\n");
  assert.throws(
    () => formatFiles([...ignored, "source.ts"], { cwd }),
    /check failed/,
  );
  assert.deepEqual(
    formatFiles([...ignored, "source.ts"], { cwd, write: true }),
    ["source.ts"],
  );
  assert.equal(
    readFileSync(path.join(cwd, "package-lock.json"), "utf8"),
    "invalid content",
  );
});

test("staged runner uses owning configs across React, server, shared and root files", (t) => {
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

test("formatter supports required languages and preserves directives, import order and JSX text", async () => {
  const samples = {
    "page.tsx":
      '"use client";\nimport Z from "z";\nimport A from "a";\nexport default function Page(){return <div><span>Hello world</span></div>}\n',
    "layout.tsx":
      'import "./z.css";\nimport "./a.css";\nexport default async function Layout(){return <html><body>Text</body></html>}\n',
    "route.ts":
      '"use server";\nexport async function action(){return {ok:true}}\n',
    "test.jsx": "export const X=()=> <div>hello</div>\n",
    "test.js": "export const x={a:1}\n",
    "test.mts": "export const x={a:1}\n",
    "test.cts": "export const x={a:1}\n",
    "config.jsonc": '{// comment\n"x":1}\n',
    "doc.md": "# Heading\n\ntext   \n",
    "doc.mdx": "# Heading\n\ntext   \n",
    "index.html": "<div><span>Text</span></div>",
    "test.mjs": "export const x={a:1}\n",
    "test.cjs": "module.exports={x:1}\n",
    "test.css": ".x{color:red;margin:0 1px}\n",
    "test.scss": "$color:red;.x{color:$color;&:hover{color:blue}}\n",
    "config.json": '{"b":1,"a":2}\n',
    "package.json": '{"version":"1.0.0","name":"example"}\n',
    "config.yml": "name: test\nitems: [one,two]\n",
  };

  for (const [file, source] of Object.entries(samples)) {
    const once = await format(file, source, config);
    assert.deepEqual(once.errors, [], file);
    const twice = await format(file, once.code, config);
    assert.equal(twice.code, once.code, file);
    assert.ok(!once.code.includes("\r"), file);

    if (source.startsWith('"use ')) {
      assert.ok(once.code.startsWith(source.split("\n")[0]));
    }

    if (file === "page.tsx") {
      assert.ok(once.code.indexOf('from "z"') < once.code.indexOf('from "a"'));
      assert.ok(once.code.includes("Hello world"));
    }

    if (file === "layout.tsx") {
      assert.ok(
        once.code.indexOf('"./z.css"') < once.code.indexOf('"./a.css"'),
      );
    }

    if (file === "package.json") {
      assert.ok(once.code.indexOf('"version"') < once.code.indexOf('"name"'));
    }
  }
});

test("effective configs enforce quality, imports, hooks and preserve boundaries", async () => {
  for (const workspace of [
    "apps/admin",
    "apps/web",
    "apps/api",
    "packages/shared",
    "packages/db",
    ".",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const file = workspace === "." ? "scripts/fixture.cjs" : "src/fixture.ts";
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(effective.rules["no-debugger"][0], 2, workspace);
    const source =
      workspace === "."
        ? "missingGlobal();\nconst unused = 1;\n"
        : "export const value: any = 1;\nconst unused = 1;\n";

    const [result] = await eslint.lintText(source, { filePath: file });
    assert.ok(result.errorCount > 0, workspace);

    if (workspace !== ".") {
      assert.equal(effective.rules["import/order"][0], 2);
      assert.equal(effective.rules["import/no-duplicates"][0], 2);
      const [valid] = await eslint.lintText(
        "export function example(_unused: string) { return 1; }",
        { filePath: file },
      );
      assert.equal(valid.errorCount, 0, workspace);
    }

    if (workspace.startsWith("apps/")) {
      const requireConfig = createRequire(
        new URL("../packages/eslint-config/package.json", import.meta.url),
      );
      assert.equal(
        effective.plugins["react-hooks"],
        requireConfig("eslint-plugin-react-hooks"),
        workspace,
      );

      for (const rule of [
        "rules-of-hooks",
        "exhaustive-deps",
        "set-state-in-effect",
        "purity",
      ]) {
        assert.equal(effective.rules[`react-hooks/${rule}`][0], 2, workspace);
      }

      const [violation] = await eslint.lintText(
        `
        import { useEffect, useState } from "react";
        export function EffectFixture() {
          const [value, setValue] = useState(0);
          useEffect(() => setValue(1), []);
          return value;
        }
      `,
        { filePath: file },
      );
      assert.ok(
        violation.messages.some(
          ({ ruleId, severity }) =>
            ruleId === "react-hooks/set-state-in-effect" && severity === 2,
        ),
        workspace,
      );
    }

    if (workspace === "apps/web" || workspace === "packages/shared") {
      assert.equal(effective.rules["no-restricted-imports"][0], 2);
    }
  }
});

test("every workspace runs readability and rejects unbraced control flow in maintained extensions", async () => {
  const { workspaces } = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const manifests = globSync(
    workspaces.map((pattern) => `${pattern}/package.json`),
    { cwd: root },
  ).sort();
  assert.ok(manifests.length > 0);

  for (const manifest of ["package.json", ...manifests]) {
    const directory = path.dirname(manifest);
    const cwd = path.join(root, directory);
    const eslint = new ESLint({ cwd });
    const config = await eslint.findConfigFile();
    assert.equal(path.dirname(config), cwd, manifest);

    if (directory !== ".") {
      const { scripts } = JSON.parse(
        readFileSync(path.join(root, manifest), "utf8"),
      );
      const readability = path
        .relative(cwd, path.join(root, "scripts/readability.mjs"))
        .replaceAll("\\", "/");
      assert.equal(
        scripts?.lint,
        `node ${readability} --verbose && eslint . --max-warnings 0`,
        manifest,
      );
    }

    for (const extension of [
      "js",
      "jsx",
      "mjs",
      "cjs",
      "ts",
      "tsx",
      "mts",
      "cts",
    ]) {
      const filePath = `src/fixture.${extension}`;
      const jsx = extension.endsWith("x");
      const result = jsx ? "<span />" : "null";
      const source = `function example(items) {
        if (items.length) return ${result};
        for (const item of items) if (item) return ${result};
        return ${result};
      }
      example([]);`;
      const [invalid] = await eslint.lintText(source, { filePath });
      assert.equal(
        invalid.messages.filter(
          ({ ruleId, severity }) => ruleId === "curly" && severity === 2,
        ).length,
        3,
        `${directory}/${filePath}: ${JSON.stringify(invalid.messages)}`,
      );
      const [valid] = await eslint.lintText(
        source
          .replace(
            `if (items.length) return ${result};`,
            `if (items.length) { return ${result}; }`,
          )
          .replace(
            `for (const item of items) if (item) return ${result};`,
            `for (const item of items) { if (item) { return ${result}; } }`,
          ),
        { filePath },
      );
      assert.equal(
        valid.errorCount,
        0,
        `${directory}/${filePath}: ${JSON.stringify(valid.messages)}`,
      );
    }
  }
});

test("admin UI modules cannot import their own umbrella but local and narrow public entries remain valid", async () => {
  const eslint = new ESLint({ cwd: path.join(root, "apps/admin") });

  for (const section of ["components", "primitives", "shell"]) {
    const filePath = `src/ui/${section}/Example/Example.ts`;

    for (const suffix of ["", "/", "/index", "/index.ts", "/index.js"]) {
      const [result] = await eslint.lintText(
        `export { Example } from "@/ui/${section}${suffix}";`,
        { filePath },
      );
      assert.ok(
        result.messages.some(
          (message) => message.ruleId === "no-restricted-imports",
        ),
        `${section}${suffix}`,
      );
    }

    for (const source of ["./Example.types", `@/ui/${section}/OtherModule`]) {
      const [result] = await eslint.lintText(
        `export { Example } from "${source}";`,
        { filePath },
      );
      assert.equal(result.errorCount, 0, `${filePath}: ${source}`);
    }
  }

  const [consumer] = await eslint.lintText(
    'export { EmailField } from "@/ui/components";',
    { filePath: "src/components/auth/Example.ts" },
  );
  assert.equal(
    consumer.errorCount,
    0,
    "existing external umbrella consumers remain supported",
  );
  const web = new ESLint({ cwd: path.join(root, "apps/web") });

  for (const source of ["./PostList", "@/components/public-ui/Container"]) {
    const [result] = await web.lintText(
      `export { Example } from "${source}";`,
      { filePath: "src/components/public-content/Example.ts" },
    );
    assert.equal(result.errorCount, 0, source);
  }

  const [boundary] = await web.lintText(
    'export { Example } from "admin/private";',
    { filePath: "src/components/public-content/Example.ts" },
  );
  assert.ok(
    boundary.messages.some(
      (message) => message.ruleId === "no-restricted-imports",
    ),
  );
});

test("invalid revisions and implicit full writes fail without touching files", () => {
  for (const args of [
    ["--format", "--full"],
    ["--format", "--base"],
    ["--format-check", "--base"],
    ["--format", "--base", "invalid-revision"],
    ["--format-check", "--ci"],
  ]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/check-changed.mjs", ...args],
      {
        cwd: root,
        env: { ...process.env, BASE_SHA: "invalid-revision" },
        encoding: "utf8",
      },
    );
    assert.notEqual(result.status, 0, args.join(" "));
  }
});

test("formatting drift is a reported failure, not an internal crash", (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-format-drift-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const drifted = path.join(directory, "drifted.ts");
  writeFileSync(drifted, "export const value={a:1}\n");

  assert.throws(
    () => formatFiles([drifted], { cwd: root }),
    (error) =>
      error instanceof FormatterFailure && /check failed/.test(error.message),
  );

  const result = spawnSync(
    process.execPath,
    ["scripts/check-changed.mjs", "--format-check", "--files", drifted],
    { cwd: root, encoding: "utf8" },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Formatting check failed \(1\)\./);
  assert.doesNotMatch(result.stderr, /at formatFiles|Node\.js v/);
});

test("CI selection runs on a clean checkout without installed dependencies", (t) => {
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
  const output = path.join(cwd, "output");
  const result = spawnSync(
    process.execPath,
    ["scripts/check-changed.mjs", "--ci"],
    {
      cwd,
      env: {
        ...process.env,
        BASE_SHA: "",
        HEAD_SHA: git("rev-parse", "HEAD").trim(),
        GITHUB_OUTPUT: output,
      },
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(output, "utf8"),
    "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\n",
  );
  const base = git("rev-parse", "HEAD").trim();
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

  const run = (...args) =>
    spawnSync(process.execPath, ["scripts/check-changed.mjs", ...args], {
      cwd,
      env: {
        ...process.env,
        BASE_SHA: base,
        HEAD_SHA: git("rev-parse", "HEAD").trim(),
        GITHUB_OUTPUT: output,
      },
      encoding: "utf8",
    });
  writeFileSync(output, "");
  assert.equal(run("--ci").status, 0);
  assert.equal(
    readFileSync(output, "utf8"),
    "scope=full\nshould_validate=true\nshould_validate_agents=true\nshould_build=true\nshould_integrate=true\nturbo_filters=full\n",
  );

  for (const args of [
    ["--format-check", "--ci"],
    ["--format-check", "--files", sourceFile],
    ["--format", "--files", sourceFile],
  ]) {
    const missing = run(...args);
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
  const drift = run("--format-check", "--ci");
  assert.notEqual(drift.status, 0);
  assert.match(drift.stderr, /Formatting check failed/);
  assert.equal(run("--format", "--files", sourceFile).status, 0);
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

test("lint-staged preserves partial unstaged edits and handles paths with spaces", async (t) => {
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
});

test("staged test planning follows manifest dependencies and bounds rename fallback", () => {
  const testScript = { test: "vitest run" };
  const manifests = new Map([
    [
      "apps/admin",
      { name: "admin", scripts: testScript, dependencies: { bridge: "*" } },
    ],
    ["apps/web", { name: "web", scripts: testScript }],
    ["packages/bridge", { name: "bridge", dependencies: { shared: "*" } }],
    ["packages/shared", { name: "shared", scripts: testScript }],
  ]);
  const oldEditor = "apps/admin/src/components/admin/PostForm/PostForm.tsx";
  const movedEditor = "apps/admin/src/features/posts/PostForm/PostForm.tsx";
  const renamed = projectTests(
    [
      { status: "D", file: oldEditor },
      { status: "A", file: movedEditor },
    ],
    manifests,
  );
  assert.equal(renamed.length, 1);
  const [admin] = renamed;
  assert.equal(admin.directory, "apps/admin");
  assert.equal(admin.fallback.file, oldEditor);
  assert.deepEqual(admin.related, [
    oldEditor,
    movedEditor,
    "apps/admin/src/lib/api/boundary.test.ts",
  ]);
  assert.deepEqual(
    projectTests(
      [{ status: "A", file: "packages/shared/src/new.ts" }],
      manifests,
    ).map(({ directory, fallback }) => [directory, fallback]),
    [
      ["apps/admin", undefined],
      ["packages/shared", undefined],
    ],
  );
});

test("pre-commit selects affected Vitest files and blocks a broken staged snapshot", async (t) => {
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

test("type import grouping and readability boundaries agree without disabling either rule", async () => {
  const eslint = new ESLint({ cwd: path.join(root, "apps/web") });
  const source =
    'import styles from "./styles.module.css";\n\nimport type { ReactNode } from "react";\n\nexport const example = styles;\nexport type Child = ReactNode;\n';
  const [clean] = await eslint.lintText(source, {
    filePath: "src/components/ReadabilityImportFixture.ts",
  });
  assert.equal(clean.errorCount, 0, JSON.stringify(clean.messages));
  assert.equal(formatReadability(source, "fixture.ts"), source);
  const [invalid] = await eslint.lintText(
    source.replace(";\n\nimport type", ";\nimport type"),
    { filePath: "src/components/ReadabilityImportFixture.ts" },
  );
  assert.ok(
    invalid.messages.some((message) => message.ruleId === "import/order"),
  );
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

test("owning lint configs reject incorrect import ordering", async () => {
  for (const workspace of [
    ".",
    "apps/api",
    "apps/admin",
    "apps/web",
    "packages/db",
    "packages/shared",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const filePath =
      workspace === "." ? "scripts/fixture.mjs" : "src/fixture.ts";

    const [invalid] = await eslint.lintText(
      'import z from "z";\nimport a from "a";\n\nexport { z, a };\n',
      { filePath },
    );
    assert.ok(
      invalid.messages.some((message) => message.ruleId === "import/order"),
      workspace,
    );
    const [valid] = await eslint.lintText(
      'import a from "a";\nimport z from "z";\n\nexport { a, z };\n',
      { filePath },
    );
    assert.equal(valid.errorCount, 0, workspace);
  }
});

test("owning lint configs reject focused tests and allow ordinary tests", async () => {
  for (const workspace of [
    ".",
    "apps/api",
    "apps/admin",
    "apps/web",
    "packages/db",
    "packages/shared",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const filePath =
      workspace === "." ? "scripts/fixture.test.mjs" : "src/fixture.test.ts";

    const ordinarySource = `import { describe, it, test } from "node:test";

describe("suite", () => {
  it("case", () => {});
  test("another case", () => {});
});
`;
    const focusedSource = ordinarySource.replaceAll(
      /^(\s*)(describe|it|test)\(/gm,
      "$1$2.only(",
    );

    const [focused] = await eslint.lintText(focusedSource, { filePath });
    assert.deepEqual(
      focused.messages.map(({ ruleId, line }) => [ruleId, line]),
      [
        ["no-restricted-syntax", 3],
        ["no-restricted-syntax", 4],
        ["no-restricted-syntax", 5],
      ],
      workspace,
    );

    const [ordinary] = await eslint.lintText(ordinarySource, { filePath });
    assert.deepEqual(ordinary.messages, [], workspace);
  }
});

test("formatter checks Markdown and typed module extensions rather than skipping them", (t) => {
  const cwd = fixture(t);

  for (const file of [
    "fixture.md",
    "fixture.mdx",
    "fixture.mts",
    "fixture.cts",
    "fixture.jsonc",
    "fixture.html",
  ]) {
    const source =
      file.endsWith("md") || file.endsWith("mdx")
        ? "# Heading\n\ntext   \n"
        : file.endsWith("jsonc")
          ? '{"x":1}\n'
          : file.endsWith("html")
            ? "<div><span>Text</span></div>"
            : "export const x={a:1}\n";
    writeFileSync(path.join(cwd, file), source);
    assert.throws(() => formatFiles([file], { cwd }), /check failed/, file);
    formatFiles([file], { cwd, write: true });
    formatFiles([file], { cwd });
  }
});

test("formatter writes stabilize nested mock calls before reporting success", (t) => {
  const cwd = fixture(t);
  const file = "fixture.ts";
  writeFileSync(
    path.join(cwd, file),
    'describe("Breadcrumbs", () => {\n  it("shows title", async () => {\n    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ item: { title } }) }));\n  });\n});\n',
  );
  formatFiles([file], { cwd, write: true });
  const once = readFileSync(path.join(cwd, file), "utf8");
  formatFiles([file], { cwd });
  formatFiles([file], { cwd, write: true });
  assert.equal(readFileSync(path.join(cwd, file), "utf8"), once);
});

test("staged planning retains a DB project and falls back for non-module inputs", () => {
  const manifests = new Map([
    [
      "apps/api",
      {
        name: "api",
        scripts: { test: "vitest run" },
        dependencies: { db: "*" },
      },
    ],
    ["packages/db", { name: "db", scripts: { test: "vitest run" } }],
  ]);
  const dbSource = { status: "M", file: "packages/db/src/client.ts" };
  const schema = { status: "M", file: "packages/db/prisma/schema.prisma" };
  const config = { status: "M", file: "apps/api/vitest.config.mts" };

  assert.deepEqual(
    projectTests([dbSource], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [
      ["apps/api", undefined],
      ["packages/db", undefined],
    ],
  );
  assert.deepEqual(
    projectTests([schema], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [
      ["apps/api", schema],
      ["packages/db", schema],
    ],
  );
  assert.deepEqual(
    projectTests([config], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [["apps/api", config]],
  );
});
